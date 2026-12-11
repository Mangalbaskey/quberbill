/**
 * bharat_business/public/js/bharat_business_auth.js
 *
 * QuberBill Email-First Authentication Flow:
 * - Login: Email (or Username) + Password.
 * - Sign Up: 3-step Email OTP Verification -> Shop Profile -> POS Launch.
 *   Step 1: Enter Email -> Brevo sends 6-digit OTP
 *   Step 2: Enter & Verify 6-digit OTP
 *   Step 3: Enter Full Name, Password, Shop Name -> Instant Registration
 */

(function () {
    if (!window.location.pathname.startsWith("/login")) {
        return;
    }

    let signupEmail = "";
    let resendTimer = null;
    let resendSeconds = 45;

    $(document).ready(function () {
        setupQuberBillAuth();
        overrideFrappeLoginRouting();
        handleViewSwitch();
        setTimeout(overrideFrappeLoginRouting, 50);
        setTimeout(overrideFrappeLoginRouting, 200);
    });

    $(window).on("hashchange", function () {
        overrideFrappeLoginRouting();
        handleViewSwitch();
    });

    function overrideFrappeLoginRouting() {
        if (window.login) {
            window.login.signup = function () { handleViewSwitch(); };
            window.login.login = function () { handleViewSwitch(); };
            window.login.forgot = function () { handleViewSwitch(); };
            window.login.reset_sections = function () { /* prevent Frappe hiding QuberBill */ };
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

                        <button type="button" id="qb-btn-demo" class="qb-secondary-btn" style="width: 100%; margin-top: 10px;">
                            Try Demo (No Account Needed)
                        </button>

                        <div class="qb-auth-footer">
                            Don't have an account? 
                            <a href="#signup" id="qb-link-to-signup">Create Free Account</a>
                        </div>
                    </form>
                </div>

                <!-- ==========================================
                     VIEW: SIGN UP (3-Step Email OTP Registration)
                     ========================================== -->
                <div id="qb-view-signup" class="qb-auth-view" style="display: none;">
                    <!-- Stepper Bar -->
                    <div class="qb-stepper">
                        <div class="qb-step qb-step-active" id="qb-stepper-1">
                            <span class="qb-step-num">1</span>
                            <span class="qb-step-title">Email</span>
                        </div>
                        <div class="qb-step-line"></div>
                        <div class="qb-step" id="qb-stepper-2">
                            <span class="qb-step-num">2</span>
                            <span class="qb-step-title">Verify OTP</span>
                        </div>
                        <div class="qb-step-line"></div>
                        <div class="qb-step" id="qb-stepper-3">
                            <span class="qb-step-num">3</span>
                            <span class="qb-step-title">Shop Details</span>
                        </div>
                    </div>

                    <!-- STEP 1: Enter Email -->
                    <div id="qb-step-1" class="qb-substep">
                        <form id="qb-form-step1" class="flex flex-col gap-4">
                            <div class="qb-field">
                                <label class="qb-label" for="qb_reg_email">Email Address</label>
                                <input type="email" id="qb_reg_email" class="form-control" placeholder="name@example.com" autocomplete="email" required>
                                <span class="text-xs text-slate-400 mt-1" style="font-size: 12px; color: #94a3b8;">
                                    We'll send a 6-digit confirmation code via email to verify your address.
                                </span>
                            </div>

                            <button type="submit" id="qb-btn-send-otp" class="qb-primary-btn">
                                Send Verification Code →
                            </button>

                            <div class="qb-auth-footer">
                                Already registered? 
                                <a href="#login">Sign In</a>
                            </div>
                        </form>
                    </div>

                    <!-- STEP 2: Enter OTP Code -->
                    <div id="qb-step-2" class="qb-substep" style="display: none;">
                        <form id="qb-form-step2" class="flex flex-col gap-4">
                            <div class="qb-otp-sent-info">
                                <span>Code sent to <b id="qb-display-email" style="color: #FF6B00;"></b></span>
                                <button type="button" id="qb-btn-change-email" style="background:none; border:none; color: #94a3b8; cursor:pointer; font-size: 12px; text-decoration: underline;">Change</button>
                            </div>

                            <div class="qb-field">
                                <label class="qb-label" for="qb_otp_code" style="text-align: center; display: block;">Enter 6-Digit Code</label>
                                <input type="text" id="qb_otp_code" class="form-control qb-otp-input" placeholder="••••••" maxlength="6" inputmode="numeric" autocomplete="one-time-code" required>
                            </div>

                            <button type="submit" id="qb-btn-verify-otp" class="qb-primary-btn">
                                Verify & Continue →
                            </button>

                            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; color: #94a3b8;">
                                <span id="qb-resend-timer-text">Resend in <span id="qb-resend-sec">45</span>s</span>
                                <button type="button" id="qb-btn-resend-otp" style="display:none; background:none; border:none; color: #FF6B00; cursor:pointer; font-size: 12.5px; font-weight: 600; text-decoration: underline;">Resend Code</button>
                            </div>

                            <div class="qb-auth-footer">
                                <a href="#login">Back to Sign In</a>
                            </div>
                        </form>
                    </div>

                    <!-- STEP 3: Complete Shop Profile -->
                    <div id="qb-step-3" class="qb-substep" style="display: none;">
                        <form id="qb-form-step3" class="flex flex-col gap-3">
                            <div class="qb-verified-badge" style="display: flex; align-items: center; justify-content: space-between;">
                                <span style="display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #10b981; font-weight: 600;">
                                    ✓ Email Verified: <span id="qb-confirmed-email" style="color: #6ee7b7;"></span>
                                </span>
                            </div>

                            <div class="qb-field">
                                <label class="qb-label" for="qb_owner_name">Your Full Name</label>
                                <input type="text" id="qb_owner_name" class="form-control" placeholder="e.g. Ramesh Kumar" required>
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
                                    <option value="grocery">Grocery & Supermarket / Kirana</option>
                                    <option value="retail">Clothing, Footwear & Apparel</option>
                                    <option value="retail">Electronics, Mobile & Accessories</option>
                                    <option value="restaurant">Restaurant, Cafe & Food Court</option>
                                    <option value="retail">Pharmacy & Medical Store</option>
                                    <option value="wholesale">Wholesale & General Merchandise</option>
                                    <option value="retail">Hardware & Sanitary Store</option>
                                    <option value="retail">Other Retail Business</option>
                                </select>
                            </div>

                            <button type="submit" id="qb-btn-complete-reg" class="qb-primary-btn mt-2">
                                🚀 Create Account & Open POS
                            </button>

                            <div class="qb-auth-footer">
                                Already registered? 
                                <a href="#login">Sign In</a>
                            </div>
                        </form>
                    </div>
                </div>

                <!-- ==========================================
                     VIEW: FORGOT PASSWORD
                     ========================================== -->
                <div id="qb-view-forgot" class="qb-auth-view" style="display: none;">
                    <form id="qb-form-forgot" class="flex flex-col gap-4">
                        <div class="text-sm text-slate-400" style="color: #94a3b8; font-size: 13px;">
                            Enter your registered email address to receive password reset instructions.
                        </div>

                        <div class="qb-field">
                            <label class="qb-label" for="qb_forgot_email">Email Address</label>
                            <input type="email" id="qb_forgot_email" class="form-control" placeholder="name@example.com" required>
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

        // Inject into primary login card
        const $targetHead = $("section.for-login .page-card-head").length 
            ? $("section.for-login .page-card-head").first() 
            : $(".page-card-head").first();

        if ($targetHead.length) {
            $(authHtml).insertAfter($targetHead);
        }

        bindEvents();
        handleViewSwitch();
    }

    function switchSignupStep(step) {
        hideAlert();
        $(".qb-substep").hide();
        $(".qb-step").removeClass("qb-step-active qb-step-done");

        if (step === 1) {
            $("#qb-step-1").show();
            $("#qb-stepper-1").addClass("qb-step-active");
            $("#qb_reg_email").focus();
            $(".page-card-head h4, .text-3xl-bold").text("Create Free Account");
            $(".page-card-subtitle").text("Enter your email to verify your account.");
        } else if (step === 2) {
            $("#qb-step-2").show();
            $("#qb-stepper-1").addClass("qb-step-done");
            $("#qb-stepper-2").addClass("qb-step-active");
            $("#qb-display-email").text(signupEmail);
            $("#qb_otp_code").val("").focus();
            $(".page-card-head h4, .text-3xl-bold").text("Verify Your Email");
            $(".page-card-subtitle").text("Enter the 6-digit code sent to " + signupEmail);
            startResendTimer();
        } else if (step === 3) {
            $("#qb-step-3").show();
            $("#qb-stepper-1, #qb-stepper-2").addClass("qb-step-done");
            $("#qb-stepper-3").addClass("qb-step-active");
            $("#qb-confirmed-email").text(signupEmail);
            $("#qb_owner_name").focus();
            $(".page-card-head h4, .text-3xl-bold").text("Setup Your Shop");
            $(".page-card-subtitle").text("Complete your details to start billing.");
        }
    }

    function startResendTimer() {
        clearInterval(resendTimer);
        resendSeconds = 45;
        $("#qb-resend-sec").text(resendSeconds);
        $("#qb-resend-timer-text").show();
        $("#qb-btn-resend-otp").hide();

        resendTimer = setInterval(function () {
            resendSeconds--;
            if (resendSeconds <= 0) {
                clearInterval(resendTimer);
                $("#qb-resend-timer-text").hide();
                $("#qb-btn-resend-otp").show();
            } else {
                $("#qb-resend-sec").text(resendSeconds);
            }
        }, 1000);
    }

    function handleViewSwitch() {
        const hash = window.location.hash;
        hideAlert();

        $("section.for-login").show();
        $("section.for-signup, section.for-forgot, section.for-email-login, section.for-login-with-email-link, .sign-up-message, .form-signin").hide();

        if (hash === "#signup") {
            $("body").addClass("qb-mode-signup");
            $("#qb-view-login, #qb-view-forgot").hide();
            $("#qb-view-signup").show();
            // Start at step 1 if not already on step 2 or 3
            if (!signupEmail) {
                switchSignupStep(1);
            }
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
        // Try Demo click
        $(document).on("click", "#qb-btn-demo", function () {
            const $btn = $(this);
            $btn.prop("disabled", true).text("Starting Demo...");
            hideAlert();
            frappe.call({
                method: "bharat_business.setup.auth_routing.demo_login",
                callback: function (r) {
                    if (r.message && r.message.redirect_to) {
                        window.location.href = r.message.redirect_to;
                    } else {
                        $btn.prop("disabled", false).text("Try Demo (No Account Needed)");
                        showAlert("Could not start demo. Please try again.", "red");
                    }
                },
                error: function () {
                    $btn.prop("disabled", false).text("Try Demo (No Account Needed)");
                    showAlert("Could not start demo. Please try again.", "red");
                }
            });
        });

        // Navigation clicks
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

            function resetLoginBtn(msg) {
                $btn.prop("disabled", false).text("Sign In to Counter →");
                if (window.frappe && frappe.dom && frappe.dom.unfreeze) {
                    frappe.dom.unfreeze();
                }
                if (msg) showAlert(msg, "red");
            }

            frappe.call({
                type: "POST",
                url: "/api/method/login",
                args: {
                    cmd: "login",
                    usr: usr,
                    pwd: pwd,
                    device: "desktop"
                },
                statusCode: {
                    200: function (r) {
                        if (r && r.message === "Logged In") {
                            showAlert("Sign in successful! Opening counter...", "green");
                            setTimeout(function () {
                                window.location.href = "/app/bb-pos";
                            }, 300);
                        } else if (r && r.message && r.message.status === "success") {
                            showAlert("Sign in successful! Opening counter...", "green");
                            setTimeout(function () {
                                window.location.href = r.message.redirect_to || "/app/bb-pos";
                            }, 300);
                        } else {
                            resetLoginBtn("Invalid credentials. Please check your email or password.");
                        }
                    },
                    401: function () {
                        resetLoginBtn("Incorrect email/username or password.");
                    },
                    403: function () {
                        resetLoginBtn("Access restricted or account disabled.");
                    },
                    500: function () {
                        resetLoginBtn("Server error. Please try again in a moment.");
                    }
                },
                error: function (err) {
                    resetLoginBtn((err && err.message) || "Invalid credentials. Please check your details.");
                }
            });
        });

        // ----------------------------------------------------
        // SIGN UP - STEP 1: Send OTP to Email
        // ----------------------------------------------------
        $(document).on("submit", "#qb-form-step1", function (e) {
            e.preventDefault();
            const email = ($("#qb_reg_email").val() || "").trim().toLowerCase();

            if (!email || !email.includes("@")) {
                showAlert("Please enter a valid email address.", "red");
                $("#qb_reg_email").focus();
                return;
            }

            hideAlert();
            const $btn = $("#qb-btn-send-otp");
            $btn.prop("disabled", true).text("Sending verification code...");

            frappe.call({
                method: "bharat_business.utils.email_otp.send_email_otp",
                args: {
                    email: email,
                    purpose: "signup"
                },
                callback: function (r) {
                    $btn.prop("disabled", false).text("Send Verification Code →");
                    if (r.message && r.message.status === "success") {
                        signupEmail = email;
                        switchSignupStep(2);
                        showAlert("Verification code sent to " + email + ". Check your inbox!", "green");
                    } else {
                        showAlert("Could not send code. Please try again.", "red");
                    }
                },
                error: function (err) {
                    $btn.prop("disabled", false).text("Send Verification Code →");
                    showAlert(err.message || "Could not send verification code.", "red");
                }
            });
        });

        // Change Email button on Step 2
        $(document).on("click", "#qb-btn-change-email", function () {
            switchSignupStep(1);
        });

        // Resend Code button on Step 2
        $(document).on("click", "#qb-btn-resend-otp", function () {
            if (!signupEmail) {
                switchSignupStep(1);
                return;
            }
            hideAlert();
            const $btn = $(this);
            $btn.prop("disabled", true).text("Sending...");

            frappe.call({
                method: "bharat_business.utils.email_otp.send_email_otp",
                args: {
                    email: signupEmail,
                    purpose: "signup"
                },
                callback: function (r) {
                    $btn.prop("disabled", false).text("Resend Code");
                    if (r.message && r.message.status === "success") {
                        startResendTimer();
                        showAlert("A fresh verification code was sent to " + signupEmail, "green");
                    }
                },
                error: function (err) {
                    $btn.prop("disabled", false).text("Resend Code");
                    showAlert(err.message || "Failed to resend code. Please wait.", "red");
                }
            });
        });

        // ----------------------------------------------------
        // SIGN UP - STEP 2: Verify OTP Code
        // ----------------------------------------------------
        $(document).on("submit", "#qb-form-step2", function (e) {
            e.preventDefault();
            const otp = ($("#qb_otp_code").val() || "").trim();

            if (!otp || otp.length < 6) {
                showAlert("Please enter the complete 6-digit code.", "red");
                $("#qb_otp_code").focus();
                return;
            }

            hideAlert();
            const $btn = $("#qb-btn-verify-otp");
            $btn.prop("disabled", true).text("Verifying code...");

            frappe.call({
                method: "bharat_business.utils.email_otp.verify_email_otp",
                args: {
                    email: signupEmail,
                    otp: otp
                },
                callback: function (r) {
                    $btn.prop("disabled", false).text("Verify & Continue →");
                    if (r.message && r.message.status === "success") {
                        clearInterval(resendTimer);
                        switchSignupStep(3);
                        showAlert("Email confirmed! Now complete your shop profile.", "green");
                    } else {
                        showAlert("Verification failed. Please check the code.", "red");
                    }
                },
                error: function (err) {
                    $btn.prop("disabled", false).text("Verify & Continue →");
                    showAlert(err.message || "Incorrect verification code. Please check and try again.", "red");
                }
            });
        });

        // ----------------------------------------------------
        // SIGN UP - STEP 3: Complete Registration & Open POS
        // ----------------------------------------------------
        $(document).on("submit", "#qb-form-step3", function (e) {
            e.preventDefault();
            const fullName = ($("#qb_owner_name").val() || "").trim();
            const password = $("#qb_reg_pwd").val();
            const confirmPassword = $("#qb_reg_pwd_confirm").val();
            const businessName = ($("#qb_business_name").val() || "").trim();
            const businessType = $("#qb_business_type").val();

            if (!fullName) {
                showAlert("Please enter your full name.", "red");
                $("#qb_owner_name").focus();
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

            function resetRegBtn(msg) {
                $btn.prop("disabled", false).text("🚀 Create Account & Open POS");
                if (window.frappe && frappe.dom && frappe.dom.unfreeze) {
                    frappe.dom.unfreeze();
                }
                if (msg) showAlert(msg, "red");
            }

            frappe.call({
                method: "bharat_business.utils.email_otp.register_merchant_with_email",
                args: {
                    email: signupEmail,
                    password: password,
                    full_name: fullName,
                    business_name: businessName,
                    business_type: businessType
                },
                statusCode: {
                    200: function (r) {
                        if (r && r.message && r.message.status === "success") {
                            showAlert("Account created successfully! Opening QuberBill POS...", "green");
                            setTimeout(function () {
                                window.location.href = r.message.redirect_to || "/app/bb-pos";
                            }, 500);
                        } else {
                            resetRegBtn("Registration could not be completed. Please try again.");
                        }
                    },
                    403: function () {
                        resetRegBtn("Permission error during setup. Please try again.");
                    },
                    500: function () {
                        resetRegBtn("Server error during registration. Please try again.");
                    }
                },
                error: function (err) {
                    resetRegBtn((err && err.message) || "Registration failed. Please verify your details.");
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
