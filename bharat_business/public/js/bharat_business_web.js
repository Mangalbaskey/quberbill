/**
 * bharat_business/public/js/bharat_business_web.js
 *
 * QuberBill Email-First Authentication Flow:
 * - Login: Email (or Username) + Password.
 * - Sign Up: Full Name, Email, Password, Business Name, Business Type -> Register & Launch POS.
 */

(function () {
    if (!window.location.pathname.startsWith("/login")) {
        return;
    }

    $(document).ready(function () {
        setupQuberBillAuth();
        overrideFrappeLoginRouting();
        handleViewSwitch();
        setTimeout(overrideFrappeLoginRouting, 50);
        setTimeout(overrideFrappeLoginRouting, 200);
    });

    // Handle hash change (e.g. clicking #signup, #login, or #forgot)
    $(window).on("hashchange", function () {
        overrideFrappeLoginRouting();
        handleViewSwitch();
    });

    function overrideFrappeLoginRouting() {
        if (window.login) {
            window.login.signup = function () { handleViewSwitch(); };
            window.login.login = function () { handleViewSwitch(); };
            window.login.forgot = function () { handleViewSwitch(); };
            window.login.reset_sections = function () { /* prevent Frappe from hiding QuberBill */ };
        }
    }

    function setupQuberBillAuth() {
        const $pageCard = $(".page-card");
        if (!$pageCard.length) return;

        if ($("#qb-auth-container").length) return;

        // Hide standard Frappe forms and links
        $(".form-signin, .for-signup, .for-forgot, .for-email-login, .for-login-with-email-link, .sign-up-message").hide();

        const authHtml = `
            <div id="qb-auth-container" class="qb-auth-container w-full">
                <!-- ==========================================
                     VIEW: LOGIN (Email + Password)
                     ========================================== -->
                <div id="qb-view-login" class="qb-auth-view">
                    <form id="qb-form-login" class="flex flex-col gap-4">
                        <div class="qb-field">
                            <label class="qb-label" for="qb_login_email">Email Address or Username</label>
                            <input type="text" id="qb_login_email" class="form-control" 
                                placeholder="name@example.com" autocomplete="username" required>
                        </div>

                        <div class="qb-field">
                            <label class="qb-label" for="qb_login_pwd">
                                <span>Password</span>
                                <a href="#forgot" id="qb-link-to-forgot" class="text-xs text-amber-500 hover:underline">Forgot password?</a>
                            </label>
                            <div class="qb-input-wrap">
                                <input type="password" id="qb_login_pwd" class="form-control" 
                                    placeholder="••••••••" autocomplete="current-password" required>
                                <button type="button" class="qb-pwd-toggle" tabindex="-1" title="Show/Hide Password">👁</button>
                            </div>
                        </div>

                        <button type="submit" id="qb-btn-login" class="qb-primary-btn">
                            Sign In to Counter →
                        </button>

                        <div class="qb-auth-footer">
                            Don't have an account? 
                            <a href="#signup" id="qb-link-to-signup">Create Free Account</a>
                        </div>
                    </form>
                </div>

                <!-- ==========================================
                     VIEW: SIGN UP (Email Registration)
                     ========================================== -->
                <div id="qb-view-signup" class="qb-auth-view" style="display: none;">
                    <form id="qb-form-signup" class="flex flex-col gap-3">
                        <div class="qb-field">
                            <label class="qb-label" for="qb_owner_name">Your Full Name</label>
                            <input type="text" id="qb_owner_name" class="form-control" placeholder="e.g. Ramesh Kumar" required>
                        </div>

                        <div class="qb-field">
                            <label class="qb-label" for="qb_reg_email">Email Address</label>
                            <input type="email" id="qb_reg_email" class="form-control" placeholder="e.g. ramesh@example.com" required>
                        </div>

                        <div class="qb-form-row">
                            <div class="qb-field">
                                <label class="qb-label" for="qb_reg_pwd">Password</label>
                                <div class="qb-input-wrap">
                                    <input type="password" id="qb_reg_pwd" class="form-control" placeholder="Min. 6 chars" required>
                                    <button type="button" class="qb-pwd-toggle" tabindex="-1" title="Show/Hide Password">👁</button>
                                </div>
                            </div>
                            <div class="qb-field">
                                <label class="qb-label" for="qb_reg_pwd_confirm">Confirm Password</label>
                                <div class="qb-input-wrap">
                                    <input type="password" id="qb_reg_pwd_confirm" class="form-control" placeholder="Repeat password" required>
                                    <button type="button" class="qb-pwd-toggle" tabindex="-1" title="Show/Hide Password">👁</button>
                                </div>
                            </div>
                        </div>

                        <div class="qb-field">
                            <label class="qb-label" for="qb_business_name">Name of Business / Shop</label>
                            <input type="text" id="qb_business_name" class="form-control" placeholder="e.g. Sri Sai Supermarket" required>
                        </div>

                        <div class="qb-field">
                            <label class="qb-label" for="qb_business_type">Type of Business</label>
                            <select id="qb_business_type" class="form-control qb-select">
                                <option value="Grocery / Supermarket">Grocery & Supermarket / Kirana</option>
                                <option value="Retail / Apparel">Clothing, Footwear & Apparel</option>
                                <option value="Electronics">Electronics, Mobile & Accessories</option>
                                <option value="Restaurant / Cafe">Restaurant, Cafe & Food Court</option>
                                <option value="Pharmacy / Healthcare">Pharmacy & Medical Store</option>
                                <option value="General Store / Wholesale">Wholesale & General Merchandise</option>
                                <option value="Hardware / Sanitary">Hardware & Sanitary Store</option>
                                <option value="Other Retail">Other Retail Business</option>
                            </select>
                        </div>

                        <button type="submit" id="qb-btn-complete-reg" class="qb-primary-btn mt-2">
                            🚀 Create Account & Open POS
                        </button>

                        <div class="qb-auth-footer">
                            Already registered? 
                            <a href="#login" id="qb-link-to-login">Sign In</a>
                        </div>
                    </form>
                </div>

                <!-- ==========================================
                     VIEW: FORGOT PASSWORD
                     ========================================== -->
                <div id="qb-view-forgot" class="qb-auth-view" style="display: none;">
                    <form id="qb-form-forgot" class="flex flex-col gap-4">
                        <div class="text-sm text-slate-400">
                            Enter your registered email address to receive password reset instructions.
                        </div>

                        <div class="qb-field">
                            <label class="qb-label" for="qb_forgot_email">Email Address</label>
                            <input type="email" id="qb_forgot_email" class="form-control" placeholder="jane@example.com" required>
                        </div>

                        <button type="submit" id="qb-btn-forgot" class="qb-primary-btn">
                            Send Reset Instructions →
                        </button>

                        <div class="qb-auth-footer">
                            Remember your password? 
                            <a href="#login">Back to Sign In</a>
                        </div>
                    </form>
                </div>

                <!-- Alert banner -->
                <div id="qb-alert" class="qb-alert mt-3" style="display: none;">
                    <span id="qb-alert-msg"></span>
                </div>
            </div>
        `;

        // Inject into primary login card only
        const $targetHead = $("section.for-login .page-card-head").length 
            ? $("section.for-login .page-card-head").first() 
            : $(".page-card-head").first();

        if ($targetHead.length) {
            $(authHtml).insertAfter($targetHead);
        }

        // Attach event handlers
        bindEvents();
        handleViewSwitch();
    }

    function handleViewSwitch() {
        const hash = window.location.hash;
        hideAlert();

        // Keep the auth container section visible even if Frappe tries to switch sections
        $("section.for-login").show();
        $("section.for-signup, section.for-forgot, section.for-email-login, section.for-login-with-email-link, .sign-up-message, .form-signin").hide();

        if (hash === "#signup") {
            $("body").addClass("qb-mode-signup");
            $("#qb-view-login, #qb-view-forgot").hide();
            $("#qb-view-signup").show();
            $(".page-card-head h4, .text-3xl-bold").text("Create Free Account");
            $(".page-card-subtitle").text("Get started with fast billing in 60 seconds.");
            $("#qb_owner_name").focus();
        } else if (hash === "#forgot") {
            $("body").removeClass("qb-mode-signup");
            $("#qb-view-login, #qb-view-signup").hide();
            $("#qb-view-forgot").show();
            $(".page-card-head h4, .text-3xl-bold").text("Reset Password");
            $(".page-card-subtitle").text("We'll send password reset instructions to your email.");
            $("#qb_forgot_email").focus();
        } else {
            $("body").removeClass("qb-mode-signup");
            $("#qb-view-signup, #qb-view-forgot").hide();
            $("#qb-view-login").show();
            $(".page-card-head h4, .text-3xl-bold").text("Sign In");
            $(".page-card-subtitle").text("Enter your email and password to continue.");
            $("#qb_login_email").focus();
        }
    }

    function bindEvents() {
        // Switch between views via links
        $(document).on("click", "#qb-link-to-signup, a[href='#signup']", function (e) {
            e.preventDefault();
            window.location.hash = "#signup";
            overrideFrappeLoginRouting();
            handleViewSwitch();
        });

        $(document).on("click", "#qb-link-to-login, a[href='#login']", function (e) {
            e.preventDefault();
            window.location.hash = "#login";
            overrideFrappeLoginRouting();
            handleViewSwitch();
        });

        $(document).on("click", "#qb-link-to-forgot, a[href='#forgot']", function (e) {
            e.preventDefault();
            window.location.hash = "#forgot";
            overrideFrappeLoginRouting();
            handleViewSwitch();
        });

        // Toggle password visibility
        $(document).on("click", ".qb-pwd-toggle", function () {
            const $input = $(this).siblings("input");
            const isPwd = $input.attr("type") === "password";
            $input.attr("type", isPwd ? "text" : "password");
            $(this).text(isPwd ? "🙈" : "👁");
        });

        // ----------------------------------------------------
        // LOGIN: Email / Username + Password
        // ----------------------------------------------------
        $(document).on("submit", "#qb-form-login", function (e) {
            e.preventDefault();
            const usr = ($("#qb_login_email").val() || "").trim();
            const pwd = $("#qb_login_pwd").val();

            if (!usr) {
                showAlert("Please enter your email address or username.", "red");
                $("#qb_login_email").focus();
                return;
            }
            if (!pwd) {
                showAlert("Please enter your password.", "red");
                $("#qb_login_pwd").focus();
                return;
            }

            hideAlert();
            const $btn = $("#qb-btn-login");
            $btn.prop("disabled", true).text("Signing in...");

            frappe.call({
                type: "POST",
                url: "/",
                args: {
                    cmd: "login",
                    usr: usr,
                    pwd: pwd
                },
                callback: function (r) {
                    if (r.message === "Logged In") {
                        showAlert("Sign in successful! Loading counter...", "green");
                        setTimeout(function () {
                            window.location.href = "/app/bb-pos";
                        }, 400);
                    } else if (r.message && r.message.status === "success") {
                        showAlert("Sign in successful! Loading counter...", "green");
                        setTimeout(function () {
                            window.location.href = r.message.redirect_to || "/app/bb-pos";
                        }, 400);
                    } else {
                        $btn.prop("disabled", false).text("Sign In to Counter →");
                        showAlert("Incorrect email/username or password.", "red");
                    }
                },
                error: function (err) {
                    $btn.prop("disabled", false).text("Sign In to Counter →");
                    showAlert(err.message || "Invalid credentials. Please check your details.", "red");
                }
            });
        });

        // ----------------------------------------------------
        // SIGN UP: Full Name, Email, Password, Business Info
        // ----------------------------------------------------
        $(document).on("submit", "#qb-form-signup", function (e) {
            e.preventDefault();
            const fullName = ($("#qb_owner_name").val() || "").trim();
            const email = ($("#qb_reg_email").val() || "").trim().toLowerCase();
            const password = $("#qb_reg_pwd").val();
            const confirmPassword = $("#qb_reg_pwd_confirm").val();
            const businessName = ($("#qb_business_name").val() || "").trim();
            const businessType = $("#qb_business_type").val();

            if (!fullName) {
                showAlert("Please enter your full name.", "red");
                $("#qb_owner_name").focus();
                return;
            }
            if (!email || !email.includes("@")) {
                showAlert("Please enter a valid email address.", "red");
                $("#qb_reg_email").focus();
                return;
            }
            if (!password || password.length < 6) {
                showAlert("Password must be at least 6 characters.", "red");
                $("#qb_reg_pwd").focus();
                return;
            }
            if (password !== confirmPassword) {
                showAlert("Passwords do not match. Please re-enter.", "red");
                $("#qb_reg_pwd_confirm").focus();
                return;
            }
            if (!businessName) {
                showAlert("Please enter your business or shop name.", "red");
                $("#qb_business_name").focus();
                return;
            }

            hideAlert();
            const $btn = $("#qb-btn-complete-reg");
            $btn.prop("disabled", true).text("Setting up your counter...");

            frappe.call({
                method: "bharat_business.utils.whatsapp_otp.register_merchant_with_email",
                args: {
                    email: email,
                    password: password,
                    full_name: fullName,
                    business_name: businessName,
                    business_type: businessType
                },
                callback: function (r) {
                    if (r.message && r.message.status === "success") {
                        showAlert("Account registered successfully! Opening QuberBill POS...", "green");
                        setTimeout(function () {
                            window.location.href = r.message.redirect_to || "/app/bb-pos";
                        }, 500);
                    } else {
                        $btn.prop("disabled", false).text("🚀 Create Account & Open POS");
                        showAlert("Registration failed. Please try again.", "red");
                    }
                },
                error: function (err) {
                    $btn.prop("disabled", false).text("🚀 Create Account & Open POS");
                    showAlert(err.message || "Registration failed. Please verify your details.", "red");
                }
            });
        });

        // ----------------------------------------------------
        // FORGOT PASSWORD
        // ----------------------------------------------------
        $(document).on("submit", "#qb-form-forgot", function (e) {
            e.preventDefault();
            const email = ($("#qb_forgot_email").val() || "").trim();
            if (!email || !email.includes("@")) {
                showAlert("Please enter a valid email address.", "red");
                return;
            }

            hideAlert();
            const $btn = $("#qb-btn-forgot");
            $btn.prop("disabled", true).text("Sending...");

            frappe.call({
                method: "frappe.core.doctype.user.user.reset_password",
                args: { user: email },
                callback: function (r) {
                    $btn.prop("disabled", false).text("Send Reset Instructions →");
                    showAlert("Instructions have been sent to your email.", "green");
                },
                error: function (err) {
                    $btn.prop("disabled", false).text("Send Reset Instructions →");
                    showAlert(err.message || "Could not send reset instructions. Please check email.", "red");
                }
            });
        });
    }

    function showAlert(msg, type) {
        const $alert = $("#qb-alert");
        $("#qb-alert-msg").text(msg);
        $alert.attr("data-theme", type === "green" ? "green" : "red").fadeIn(150);
    }

    function hideAlert() {
        $("#qb-alert").hide();
    }
})();
