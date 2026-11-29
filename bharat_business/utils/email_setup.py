import frappe

def setup_brevo_account():
    account_name = "Brevo"
    if not frappe.db.exists("Email Account", account_name):
        doc = frappe.new_doc("Email Account")
        doc.email_account_name = account_name
    else:
        doc = frappe.get_doc("Email Account", account_name)

    doc.email_id = frappe.conf.get("mail_login") or "mangalbaskey0102@gmail.com"
    doc.smtp_server = "smtp-relay.brevo.com"
    doc.smtp_port = 587
    doc.use_tls = 1
    doc.use_ssl = 0
    doc.auth_method = "Basic"
    doc.login_id_is_different = 1
    doc.login_id = frappe.conf.get("brevo_login_id") or "c5c635001@smtp-brevo.com"
    if frappe.conf.get("brevo_smtp_password"):
        doc.password = frappe.conf.get("brevo_smtp_password")
    doc.enable_outgoing = 1
    doc.default_outgoing = 1
    doc.enable_incoming = 0
    doc.save(ignore_permissions=True)
    frappe.db.commit()
    return "SUCCESS: Brevo Email Account saved!"

def test_send():
    frappe.sendmail(
        recipients=["mangalbaskey0102@gmail.com"],
        subject="QuberBill Frappe + Brevo Live",
        message="Email sending through Brevo is live!",
        now=True
    )
    return "SUCCESS: Email dispatched via Frappe!"
