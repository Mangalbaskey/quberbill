"""
bharat_business/utils/whatsapp_otp.py

Handles zero-cost WhatsApp OTP generation, verification, merchant registration,
and mobile-first authentication for QuberBill.
"""

import random
import re
import frappe
from frappe import _
from frappe.utils.password import update_password


def clean_phone_number(mobile_no: str) -> str:
    """Normalize Indian phone numbers to 10 digits."""
    if not mobile_no:
        return ""
    cleaned = re.sub(r"[^\d]", "", str(mobile_no))
    if cleaned.startswith("91") and len(cleaned) == 12:
        cleaned = cleaned[2:]
    elif cleaned.startswith("0") and len(cleaned) == 11:
        cleaned = cleaned[1:]
    return cleaned


def is_valid_indian_mobile(mobile_no: str) -> bool:
    """Validates 10-digit Indian mobile numbers (starts with 6, 7, 8, or 9)."""
    cleaned = clean_phone_number(mobile_no)
    return bool(re.match(r"^[6-9]\d{9}$", cleaned))


@frappe.whitelist(allow_guest=True)
def send_whatsapp_otp(mobile_no: str, purpose: str = "signup") -> dict:
    """
    Step 1 of Sign Up / Reset:
    Generates a 6-digit OTP and sends it via WhatsApp.
    """
    cleaned_mobile = clean_phone_number(mobile_no)
    if not is_valid_indian_mobile(cleaned_mobile):
        frappe.throw(_("Please enter a valid 10-digit Indian mobile number."))

    # Check if account exists
    existing = frappe.db.get_value(
        "User",
        {"mobile_no": cleaned_mobile},
        "name"
    ) or frappe.db.get_value(
        "User",
        {"email": f"{cleaned_mobile}@quberbill.com"},
        "name"
    )

    if purpose == "signup" and existing:
        frappe.throw(_("An account with mobile number +91 {0} already exists. Please Sign In.").format(cleaned_mobile))
    elif purpose == "reset_password" and not existing:
        frappe.throw(_("No account found with mobile number +91 {0}. Please Sign Up.").format(cleaned_mobile))

    rate_key = f"bb_wa_otp_rate:{cleaned_mobile}"
    request_count = frappe.cache().get_value(rate_key) or 0
    if request_count >= 5:
        frappe.throw(_("Too many OTP requests. Please wait 10 minutes before trying again."))
    frappe.cache().set_value(rate_key, request_count + 1, expires_in_sec=600)

    # Generate 6-digit OTP
    otp = f"{random.randint(100000, 999999)}"

    # Store in cache for 5 minutes
    cache_key = f"bb_wa_otp:{cleaned_mobile}"
    otp_data = {
        "otp": otp,
        "purpose": purpose,
        "attempts": 0,
    }
    frappe.cache().set_value(cache_key, otp_data, expires_in_sec=300)

    # Format WhatsApp message
    message_text = (
        f"🔐 *QuberBill Verification Code*\n\n"
        f"Your one-time security code is: *{otp}*\n\n"
        f"Valid for 5 minutes. Do not share this code with anyone.\n"
        f"— QuberBill India"
    )
    encoded_message = frappe.utils.quote(message_text)
    wa_url = f"https://api.whatsapp.com/send?phone=91{cleaned_mobile}&text={encoded_message}"

    # Try background Meta Cloud API if configured
    meta_token = frappe.conf.get("whatsapp_meta_token") or ""
    meta_phone_id = frappe.conf.get("whatsapp_phone_id") or ""
    sent_via_api = False

    if meta_token and meta_phone_id:
        try:
            import requests
            url = f"https://graph.facebook.com/v19.0/{meta_phone_id}/messages"
            headers = {
                "Authorization": f"Bearer {meta_token}",
                "Content-Type": "application/json",
            }
            payload = {
                "messaging_product": "whatsapp",
                "to": f"91{cleaned_mobile}",
                "type": "text",
                "text": {"body": message_text},
            }
            res = requests.post(url, json=payload, headers=headers, timeout=5)
            if res.status_code == 200:
                sent_via_api = True
        except Exception as e:
            frappe.logger().error(f"[QuberBill] WhatsApp API dispatch failed: {e}")

    # Log to bench console for development & audit
    frappe.logger().info(f"[QuberBill WhatsApp OTP] Mobile: +91 {cleaned_mobile} | OTP: {otp} | Purpose: {purpose}")

    is_dev = frappe.conf.get("developer_mode") or "localhost" in (frappe.local.request.host or "")

    return {
        "status": "success",
        "message": _("OTP is sent to your WhatsApp on this number: +91 {0}").format(cleaned_mobile),
        "mobile": cleaned_mobile,
        "wa_url": wa_url,
        "sent_via_api": sent_via_api,
        "dev_otp": otp if is_dev else None,
    }


@frappe.whitelist(allow_guest=True)
def verify_whatsapp_otp(mobile_no: str, otp: str) -> dict:
    """
    Step 2 of Sign Up / Reset:
    Verifies the OTP entered by user and marks mobile as verified.
    """
    cleaned_mobile = clean_phone_number(mobile_no)
    if not is_valid_indian_mobile(cleaned_mobile):
        frappe.throw(_("Invalid mobile number."))

    cache_key = f"bb_wa_otp:{cleaned_mobile}"
    otp_data = frappe.cache().get_value(cache_key)

    if not otp_data:
        frappe.throw(_("OTP has expired or was not requested. Please request a new OTP."))

    if otp_data.get("attempts", 0) >= 5:
        frappe.cache().delete_value(cache_key)
        frappe.throw(_("Too many incorrect attempts. Please request a new OTP."))

    if str(otp).strip() != str(otp_data.get("otp")).strip():
        otp_data["attempts"] = otp_data.get("attempts", 0) + 1
        frappe.cache().set_value(cache_key, otp_data, expires_in_sec=300)
        frappe.throw(_("Incorrect OTP code. Please check and try again."))

    # Clear OTP cache and mark mobile as verified for 15 minutes
    frappe.cache().delete_value(cache_key)
    verified_key = f"bb_verified_mobile:{cleaned_mobile}"
    frappe.cache().set_value(verified_key, True, expires_in_sec=900)

    return {
        "status": "success",
        "message": _("OTP verified successfully! Please complete your registration."),
        "mobile": cleaned_mobile,
    }


@frappe.whitelist(allow_guest=True)
def register_merchant(
    mobile_no: str,
    password: str,
    full_name: str,
    business_name: str,
    business_type: str = "Grocery / Supermarket"
) -> dict:
    """
    Step 3 of Sign Up:
    Completes registration with password, owner name, business name, and type.
    """
    cleaned_mobile = clean_phone_number(mobile_no)
    verified_key = f"bb_verified_mobile:{cleaned_mobile}"

    # Must be verified via WhatsApp OTP first
    if not frappe.cache().get_value(verified_key):
        frappe.throw(_("Mobile number not verified. Please verify with WhatsApp OTP first."))

    if not password or len(password) < 6:
        frappe.throw(_("Password must be at least 6 characters long."))

    if not full_name or not full_name.strip():
        frappe.throw(_("Please enter your name."))

    if not business_name or not business_name.strip():
        frappe.throw(_("Please enter your business / shop name."))

    email = f"{cleaned_mobile}@quberbill.com"

    # Check if already registered
    if frappe.db.exists("User", email) or frappe.db.exists("User", {"mobile_no": cleaned_mobile}):
        frappe.throw(_("An account with this mobile number already exists. Please Sign In."))

    # Elevate to Administrator for document creation
    frappe.set_user("Administrator")

    # 1. Create User Document
    user = frappe.get_doc({
        "doctype": "User",
        "email": email,
        "first_name": full_name.strip(),
        "mobile_no": cleaned_mobile,
        "phone": cleaned_mobile,
        "user_type": "System User",
        "send_welcome_email": 0,
    })
    user.flags.ignore_permissions = True
    user.flags.ignore_password_policy = True
    user.insert(ignore_permissions=True)

    # 2. Set user password
    update_password(user.name, password)

    # 3. Create Company if needed
    cleaned_biz_name = business_name.strip()
    if not frappe.db.exists("Company", cleaned_biz_name):
        # Ensure default warehouse types exist for ERPNext
        for wt in ["Transit", "Stores", "Raw Material", "Finished Goods", "WIP"]:
            if not frappe.db.exists("Warehouse Type", wt):
                try:
                    frappe.get_doc({"doctype": "Warehouse Type", "name": wt}).insert(ignore_permissions=True)
                except Exception:
                    pass

        # Generate clean abbreviation (e.g. SSS for Sri Sai Supermarket)
        abbr = "".join([w[0] for w in cleaned_biz_name.split() if w])[:5].upper()
        if len(abbr) < 2:
            abbr = (cleaned_biz_name[:3] or "QB").upper()

        company = frappe.get_doc({
            "doctype": "Company",
            "company_name": cleaned_biz_name,
            "abbr": abbr,
            "default_currency": "INR",
            "country": "India",
            "domain": "Retail",
            "fy_start_date": f"{frappe.utils.getdate().year}-04-01",
            "fy_end_date": f"{frappe.utils.getdate().year + 1}-03-31",
        })
        company.flags.ignore_mandatory = True
        company.insert(ignore_permissions=True)

    # 4. Create / Update BB Business Profile
    if frappe.db.exists("DocType", "BB Business Profile"):
        profile_name = f"{cleaned_biz_name} Profile"
        if not frappe.db.exists("BB Business Profile", profile_name):
            profile = frappe.get_doc({
                "doctype": "BB Business Profile",
                "profile_name": profile_name,
                "company": cleaned_biz_name,
                "created_by": user.name,
                "business_type": normalize_business_type(business_type),
                "onboarding_complete": 1,
                "is_active": 1,
                "enable_pos": 1,
                "enable_inventory": 1,
            })
            profile.flags.ignore_permissions = True
            profile.insert(ignore_permissions=True)

    # 5. Set User Permission for Company
    if not frappe.db.exists("User Permission", {"user": user.name, "allow": "Company", "for_value": cleaned_biz_name}):
        perm = frappe.get_doc({
            "doctype": "User Permission",
            "user": user.name,
            "allow": "Company",
            "for_value": cleaned_biz_name,
            "is_default": 1,
        })
        perm.flags.ignore_permissions = True
        perm.insert(ignore_permissions=True)

    frappe.db.commit()

    # Clear verified cache
    frappe.cache().delete_value(verified_key)

    # Establish session
    if hasattr(frappe.local, "login_manager") and frappe.local.login_manager:
        frappe.local.login_manager.login_as(user.name)

    return {
        "status": "success",
        "message": _("Registration complete! Welcome to QuberBill."),
        "user": user.name,
        "redirect_to": "/app/bb-pos",
    }


@frappe.whitelist(allow_guest=True)
def login_with_mobile(mobile_no: str, password: str) -> dict:
    """
    Login endpoint:
    Merchants log in using their 10-digit mobile number and password.
    """
    cleaned_mobile = clean_phone_number(mobile_no)
    if not is_valid_indian_mobile(cleaned_mobile):
        frappe.throw(_("Please enter a valid 10-digit mobile number."))

    if not password:
        frappe.throw(_("Please enter your password."))

    # Look up user by mobile number or matching email
    user = frappe.db.get_value(
        "User",
        {"mobile_no": cleaned_mobile},
        ["name", "enabled", "first_name"],
        as_dict=True
    )

    if not user:
        user = frappe.db.get_value(
            "User",
            {"email": f"{cleaned_mobile}@quberbill.com"},
            ["name", "enabled", "first_name"],
            as_dict=True
        )

    if not user:
        frappe.throw(_("No account found with this mobile number. Please Sign Up first."))

    if not user.enabled:
        frappe.throw(_("This account is currently disabled. Please contact support."))

    # Verify password
    try:
        from frappe.auth import check_password
        check_password(user.name, password)
    except Exception:
        frappe.throw(_("Incorrect password. Please check your credentials or reset via WhatsApp OTP."))

    # Login
    if hasattr(frappe.local, "login_manager") and frappe.local.login_manager:
        frappe.local.login_manager.login_as(user.name)

    # Determine redirect
    company = frappe.db.get_value("User Permission", {"user": user.name, "allow": "Company"}, "for_value")
    if not company:
        company = frappe.db.get_value("BB Business Profile", {"created_by": user.name}, "company")

    redirect_url = "/app/bb-pos" if company else "/app/bb_onboarding"

    return {
        "status": "success",
        "message": _("Login successful!"),
        "user": user.name,
        "redirect_to": redirect_url,
    }


from bharat_business.utils.email_otp import (
    send_email_otp,
    verify_email_otp,
    register_merchant_with_email,
    normalize_business_type,
)

