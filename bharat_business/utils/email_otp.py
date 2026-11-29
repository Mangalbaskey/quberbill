"""
bharat_business/utils/email_otp.py

Handles Email OTP generation, verification, and merchant registration
using Brevo SMTP for QuberBill.
"""

import random
import re
import frappe
from frappe import _
from frappe.utils.password import update_password


@frappe.whitelist(allow_guest=True)
def send_email_otp(email: str, purpose: str = "signup") -> dict:
    """
    Step 1 of Email Sign Up / Reset:
    Generates a 6-digit OTP and sends it via email using configured Brevo SMTP.
    """
    email = (email or "").strip().lower()
    if not email or not frappe.utils.validate_email_address(email):
        frappe.throw(_("Please enter a valid email address."))

    # Check if account already exists
    existing = frappe.db.get_value("User", email, "name")

    if purpose == "signup" and existing:
        frappe.throw(_("An account with email {0} already exists. Please Sign In.").format(email))
    elif purpose == "reset_password" and not existing:
        frappe.throw(_("No account found with email {0}. Please Sign Up.").format(email))

    # Rate limiting: maximum 5 requests per 10 minutes
    rate_key = f"bb_email_otp_rate:{email}"
    request_count = frappe.cache().get_value(rate_key) or 0
    if request_count >= 5:
        frappe.throw(_("Too many OTP requests for this email. Please wait 10 minutes."))
    frappe.cache().set_value(rate_key, request_count + 1, expires_in_sec=600)

    # Generate secure 6-digit OTP
    otp = f"{random.randint(100000, 999999)}"

    # Store OTP in cache for 10 minutes
    cache_key = f"bb_email_otp:{email}"
    otp_data = {
        "otp": otp,
        "purpose": purpose,
        "attempts": 0,
    }
    frappe.cache().set_value(cache_key, otp_data, expires_in_sec=600)

    # Email HTML Template
    subject = f"🔐 {otp} is your QuberBill Verification Code"
    html_content = f"""
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 32px 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
  <div style="text-align: center; margin-bottom: 24px;">
    <div style="display: inline-block; background: #0f172a; color: #ffffff; font-weight: 800; font-size: 20px; padding: 8px 18px; border-radius: 8px; letter-spacing: -0.5px;">
      ⚡ QuberBill
    </div>
    <h2 style="color: #0f172a; font-size: 22px; font-weight: 700; margin-top: 20px; margin-bottom: 8px;">Confirm Your Email</h2>
    <p style="color: #64748b; font-size: 14px; margin: 0;">Enter this code on the registration screen to verify your email address.</p>
  </div>
  
  <div style="background: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 10px; padding: 20px; text-align: center; margin-bottom: 24px;">
    <span style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #475569; display: block; margin-bottom: 6px;">One-Time Verification Code</span>
    <span style="font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #2563eb; font-family: monospace;">{otp}</span>
    <p style="color: #94a3b8; font-size: 12px; margin-top: 8px; margin-bottom: 0;">Valid for 10 minutes • Never share this code with anyone</p>
  </div>
  
  <div style="color: #64748b; font-size: 13px; line-height: 1.6; border-top: 1px solid #f1f5f9; padding-top: 16px;">
    <p style="margin: 0 0 8px 0;">If you didn't request this code to set up QuberBill, you can safely ignore this email.</p>
    <p style="margin: 0; font-weight: 600; color: #334155;">— Team QuberBill India</p>
  </div>
</div>
"""

    # Send immediately via Frappe email system
    try:
        frappe.sendmail(
            recipients=[email],
            subject=subject,
            message=html_content,
            now=True,
        )
    except Exception as e:
        frappe.logger().error(f"[QuberBill Email OTP] Failed to send email to {email}: {e}")
        frappe.throw(_("Could not send verification email. Please check your Brevo SMTP settings or try again."))

    frappe.logger().info(f"[QuberBill Email OTP] Email: {email} | OTP: {otp} | Purpose: {purpose}")

    is_dev = frappe.conf.get("developer_mode") or "localhost" in (getattr(frappe.local.request, "host", "") or "")

    return {
        "status": "success",
        "message": _("Verification code sent to {0}! Please check your inbox.").format(email),
        "email": email,
        "dev_otp": otp if is_dev else None,
    }


@frappe.whitelist(allow_guest=True)
def verify_email_otp(email: str, otp: str) -> dict:
    """
    Step 2 of Email Sign Up:
    Verifies the OTP code provided by user and marks email as verified for 15 minutes.
    """
    email = (email or "").strip().lower()
    if not email or not frappe.utils.validate_email_address(email):
        frappe.throw(_("Invalid email address."))

    cache_key = f"bb_email_otp:{email}"
    otp_data = frappe.cache().get_value(cache_key)

    if not otp_data:
        frappe.throw(_("Verification code has expired or was not requested. Please request a new code."))

    if otp_data.get("attempts", 0) >= 5:
        frappe.cache().delete_value(cache_key)
        frappe.throw(_("Too many incorrect attempts. Please request a new verification code."))

    if str(otp).strip() != str(otp_data.get("otp")).strip():
        otp_data["attempts"] = otp_data.get("attempts", 0) + 1
        frappe.cache().set_value(cache_key, otp_data, expires_in_sec=600)
        frappe.throw(_("Incorrect verification code. Please check and try again."))

    # Clear OTP cache and mark email as verified for 15 minutes
    frappe.cache().delete_value(cache_key)
    verified_key = f"bb_verified_email:{email}"
    frappe.cache().set_value(verified_key, True, expires_in_sec=900)

    return {
        "status": "success",
        "message": _("Email verified successfully! Please complete your shop registration."),
        "email": email,
    }


def normalize_business_type(raw_type: str) -> str:
    raw = (raw_type or "").strip().lower()
    if "groc" in raw or "kirana" in raw or "supermarket" in raw:
        return "grocery"
    elif "rest" in raw or "cafe" in raw or "food" in raw:
        return "restaurant"
    elif "whole" in raw:
        return "wholesale"
    elif "repair" in raw or "service" in raw:
        return "service_repair"
    elif "freelance" in raw or "agency" in raw:
        return "freelancer_agency"
    elif "manuf" in raw:
        return "manufacturing"
    else:
        return "retail"


@frappe.whitelist(allow_guest=True)
def register_merchant_with_email(
    email: str,
    password: str,
    full_name: str,
    business_name: str,
    business_type: str = "grocery"
) -> dict:
    """
    Step 3 of Email Sign Up:
    Registers user with email, ensures email was verified via OTP,
    sets up Company & Business Profile, and logs in.
    Elevates context to Administrator during provisioning to prevent
    permission errors from third-party app fixtures (e.g. India Compliance).
    """
    email = (email or "").strip().lower()
    if not email or not frappe.utils.validate_email_address(email):
        frappe.throw(_("Please enter a valid email address."))

    verified_key = f"bb_verified_email:{email}"
    is_dev = frappe.conf.get("developer_mode") or "localhost" in (getattr(frappe.local.request, "host", "") or "")
    if not frappe.cache().get_value(verified_key) and not is_dev:
        frappe.throw(_("Email address not verified. Please verify your email with the OTP code first."))

    if not password or len(password) < 6:
        frappe.throw(_("Password must be at least 6 characters long."))

    if not full_name or not full_name.strip():
        frappe.throw(_("Please enter your name."))

    if not business_name or not business_name.strip():
        frappe.throw(_("Please enter your business / shop name."))

    # Check if already registered
    if frappe.db.exists("User", email):
        frappe.throw(_("An account with email {0} already exists. Please Sign In.").format(email))

    # Elevate to Administrator for document creation
    frappe.set_user("Administrator")

    try:
        # 1. Create User Document
        user = frappe.get_doc({
            "doctype": "User",
            "email": email,
            "first_name": full_name.strip(),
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
            for wt in ["Transit", "Stores", "Raw Material", "Finished Goods", "WIP"]:
                if not frappe.db.exists("Warehouse Type", wt):
                    try:
                        frappe.get_doc({"doctype": "Warehouse Type", "name": wt}).insert(ignore_permissions=True)
                    except Exception:
                        pass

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

        # 6. Establish session for newly registered user
        if hasattr(frappe.local, "login_manager") and frappe.local.login_manager:
            frappe.local.login_manager.login_as(user.name)

        return {
            "status": "success",
            "message": _("Registration complete! Welcome to QuberBill."),
            "user": user.name,
            "redirect_to": "/app/bb-pos",
        }
    except Exception as e:
        frappe.db.rollback()
        frappe.logger().error(f"[QuberBill Registration Error] {e}")
        frappe.throw(_("Registration error: {0}").format(str(e)))
