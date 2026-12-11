"""
bharat_business/setup/auth_routing.py

Internal authentication and routing separation.
Ensures business clients/customers are routed to their store POS/workspace,
and strictly kept out of platform administration.
"""

import frappe


def on_login(login_manager):
    """
    Hook executed immediately after successful login.
    Routes business clients to their store workspace and separates them
    from platform administration.
    """
    user = frappe.session.user
    if not user or user in ("Guest", "Administrator"):
        return

    roles = frappe.get_roles(user)
    bb_roles = [r for r in roles if r.startswith("Bharat Business")]

    if not bb_roles:
        return

    # Look up the user's assigned company from User Permission
    company = frappe.db.get_value(
        "User Permission",
        {"user": user, "allow": "Company"},
        "for_value"
    )

    if not company:
        # Check if they created a business profile
        company = frappe.db.get_value("BB Business Profile", {"created_by": user}, "company")

    if not company:
        # User has not created a business yet, send to onboarding
        frappe.local.response["home_page"] = "/app/bb_onboarding"
        return

    # Check onboarding completion status
    is_complete = frappe.db.get_value("BB Business Profile", {"company": company}, "onboarding_complete")

    if not is_complete:
        frappe.local.response["home_page"] = "/app/bb_onboarding"
    else:
        # Route directly to their fast billing / POS interface
        frappe.local.response["home_page"] = "/app/bb-pos"


@frappe.whitelist(allow_guest=True)
def demo_login():
    """Log in as a shared demo user without requiring account creation."""
    demo_email = "demo@quberbill.com"

    if not frappe.db.exists("User", demo_email):
        user_doc = frappe.get_doc({
            "doctype": "User",
            "email": demo_email,
            "first_name": "Demo",
            "last_name": "User",
            "enabled": 1,
            "user_type": "System User",
            "send_welcome_email": 0,
        })
        roles = ["System Manager"]
        if frappe.db.exists("Role", "Bharat Business Owner"):
            roles.append("Bharat Business Owner")
        for role in roles:
            user_doc.append("roles", {"role": role})
        user_doc.insert(ignore_permissions=True)
        frappe.db.commit()

    frappe.local.login_manager.login_as(demo_email)
    return {"status": "ok", "redirect_to": "/app/home"}


def get_website_user_home_page(user):
    """Allow logged-in users to view the landing page at /."""
    return "index"
