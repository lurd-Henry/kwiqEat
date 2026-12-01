const CART_KEY = "kwiqEatCart";
const ACCOUNT_KEY = "kwiQeatAccount";
const ORDERS_KEY = "kwiQeatOrders";
const TOKEN_KEY = "kwiQeatToken";

// Your deployed backend
const API_BASE_URL = "https://kwiqeat-api.onrender.com/api";

const checkoutForm = document.getElementById("checkoutForm");

function getStorage(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
        return fallback;
    }
}

let cart = getStorage(CART_KEY, []);
let account = getStorage(ACCOUNT_KEY, null);

const addressSelect =
    document.getElementById("savedAddressSelect");


// =====================================
// API HELPER
// =====================================

async function apiRequest(endpoint, options = {}) {

    const token = localStorage.getItem(TOKEN_KEY);

    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(
        `${API_BASE_URL}${endpoint}`,
        {
            ...options,
            headers
        }
    );

    let data;

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.message || "Something went wrong."
        );
    }

    return data;
}


// =====================================
// CART SUMMARY
// =====================================

function calculateTotals() {

    const subtotal = cart.reduce(
        (sum, item) =>
            sum +
            Number(item.price) *
            Number(item.quantity),
        0
    );

    const delivery = cart.length ? 500 : 0;

    const service =
        Math.round(subtotal * 0.03 * 100) / 100;

    return {
        subtotal,
        delivery,
        service,
        total: subtotal + delivery + service
    };
}


function renderCheckoutSummary() {

    const container =
        document.getElementById("checkoutItems");

    if (!container) return;

    container.innerHTML = "";

    cart.forEach(item => {

        const row =
            document.createElement("div");

        row.className = "checkout-item";

        const name =
            document.createElement("span");

        name.textContent =
            `${item.name} × ${item.quantity}`;

        const price =
            document.createElement("strong");

        price.textContent =
            `₦${(
                Number(item.price) *
                Number(item.quantity)
            ).toLocaleString()}`;

        row.append(name, price);

        container.appendChild(row);
    });

    const totals = calculateTotals();

    document.getElementById(
        "checkoutSubtotal"
    ).textContent =
        `₦${totals.subtotal.toLocaleString()}`;

    document.getElementById(
        "checkoutDelivery"
    ).textContent =
        `₦${totals.delivery.toLocaleString()}`;

    document.getElementById(
        "checkoutService"
    ).textContent =
        `₦${totals.service.toLocaleString()}`;

    document.getElementById(
        "checkoutTotal"
    ).textContent =
        `₦${totals.total.toLocaleString()}`;
}


// =====================================
// SAVED ADDRESSES
// =====================================

function renderSavedAddresses() {

    if (!addressSelect) return;

    addressSelect.innerHTML =
        '<option value="">Enter a new address</option>';

    if (
        !account ||
        !Array.isArray(account.addresses)
    ) {
        return;
    }

    account.addresses.forEach(address => {

        const option =
            document.createElement("option");

        option.value = address.id;

        option.textContent =
            `${address.label} — ${address.street}, ${address.city}`;

        addressSelect.appendChild(option);
    });
}


addressSelect?.addEventListener(
    "change",
    () => {

        if (!account) return;

        const selected =
            account.addresses.find(
                address =>
                    String(address.id) ===
                    addressSelect.value
            );

        if (!selected) {

            document.getElementById(
                "address"
            ).value = "";

            document.getElementById(
                "city"
            ).value = "";

            document.getElementById(
                "landmark"
            ).value = "";

            return;
        }

        document.getElementById(
            "address"
        ).value = selected.street;

        document.getElementById(
            "city"
        ).value = selected.city;

        document.getElementById(
            "landmark"
        ).value =
            selected.landmark || "";

        const hint =
            document.getElementById(
                "savedAddressHint"
            );

        if (hint) {

            hint.textContent =
                `Using your saved ${selected.label.toLowerCase()} address.`;
        }
    }
);


// =====================================
// SAVE NEW ADDRESS
// =====================================

function saveDeliveryAddress(customer) {

    if (!account) return;

    const shouldSave =
        document.getElementById(
            "saveAddress"
        )?.checked;

    if (!shouldSave) return;

    const address = {

        id: Date.now(),

        label: "Delivery Address",

        street: customer.address,

        city: customer.city,

        landmark: customer.landmark
    };

    if (!Array.isArray(account.addresses)) {
        account.addresses = [];
    }

    const alreadyExists =
        account.addresses.some(item =>

            item.street.toLowerCase() ===
                address.street.toLowerCase() &&

            item.city.toLowerCase() ===
                address.city.toLowerCase()
        );

    if (!alreadyExists) {

        account.addresses.push(address);

        localStorage.setItem(
            ACCOUNT_KEY,
            JSON.stringify(account)
        );
    }
}


// =====================================
// PLACE ORDER
// =====================================

checkoutForm?.addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        if (!cart.length) {

            alert("Your cart is empty.");

            window.location.href =
                "cart.html";

            return;
        }

        const token =
            localStorage.getItem(
                TOKEN_KEY
            );

        /*if (!token) {

            alert(
                "Please log in before placing your order."
            );

            window.location.href =
                "account.html";

            return;
        }*/


        // ---------------------------------
        // CUSTOMER DETAILS
        // ---------------------------------

        const customer = {

            name:
                document.getElementById(
                    "fullName"
                ).value.trim(),

            phone:
                document.getElementById(
                    "phone"
                ).value.trim(),

            email:
                document.getElementById(
                    "email"
                ).value.trim(),

            address:
                document.getElementById(
                    "address"
                ).value.trim(),

            city:
                document.getElementById(
                    "city"
                ).value.trim(),

            landmark:
                document.getElementById(
                    "landmark"
                ).value.trim(),

            instructions:
                document.getElementById(
                    "instructions"
                ).value.trim()
        };


        // ---------------------------------
        // VALIDATE CUSTOMER DETAILS
        // ---------------------------------

        if (
            !customer.name ||
            !customer.phone ||
            !customer.email ||
            !customer.address ||
            !customer.city
        ) {

            alert(
                "Please complete all required delivery details."
            );

            return;
        }


        // ---------------------------------
        // PAYMENT METHOD
        // ---------------------------------

        const payment =
            document.querySelector(
                'input[name="payment"]:checked'
            )?.value;


        let paymentMethod =
            "cash_on_delivery";

        if (payment === "online") {
            paymentMethod = "paystack";
        }


        // ---------------------------------
        // DISABLE SUBMIT BUTTON
        // ---------------------------------

        const submitButton =
            checkoutForm.querySelector(
                'button[type="submit"]'
            );

        const originalButtonText =
            submitButton?.textContent;

        if (submitButton) {

            submitButton.disabled = true;

            submitButton.textContent =
                "Processing...";
        }


        try {

            // =================================
            // CREATE ORDER ON BACKEND
            // =================================

            const orderResponse =
                await apiRequest(
                    "/orders",
                    {
                        method: "POST",

                        body: JSON.stringify({

                            delivery_name:
                                customer.name,

                            delivery_phone:
                                customer.phone,

                            delivery_address:
                                `${customer.address}, ${customer.city}`,

                            delivery_instructions:
                                [
                                    customer.landmark
                                        ? `Landmark: ${customer.landmark}`
                                        : "",

                                    customer.instructions
                                ]
                                    .filter(Boolean)
                                    .join(" | "),

                            customer_note: "",

                            payment_method:
                                paymentMethod
                        })
                    }
                );


            if (
                !orderResponse.success ||
                !orderResponse.order
            ) {

                throw new Error(
                    "Order could not be created."
                );
            }


            const order =
                orderResponse.order;


            // =================================
            // SAVE ADDRESS
            // =================================

            saveDeliveryAddress(customer);


            // =================================
            // CASH ON DELIVERY
            // =================================

            if (
                paymentMethod ===
                "cash_on_delivery"
            ) {

                const orders =
                    getStorage(
                        ORDERS_KEY,
                        []
                    );

                orders.push(order);

                localStorage.setItem(
                    ORDERS_KEY,
                    JSON.stringify(orders)
                );

                localStorage.setItem(
                    "kwiQeatLatestOrder",
                    JSON.stringify(order)
                );

                localStorage.removeItem(
                    CART_KEY
                );

                window.location.href =
                    "order-success.html";

                return;
            }


            // =================================
            // PAYSTACK
            // =================================

            if (
                paymentMethod ===
                "paystack"
            ) {

                if (!customer.email) {

                    throw new Error(
                        "A valid email address is required for Paystack."
                    );
                }


                const paymentResponse =
                    await apiRequest(
                        "/payments/initialize",
                        {
                            method: "POST",

                            body: JSON.stringify({

                                order_id:
                                    order.id,

                                email:
                                    customer.email
                            })
                        }
                    );


                if (
                    !paymentResponse.success ||
                    !paymentResponse.authorization_url
                ) {

                    throw new Error(
                        "Unable to initialize Paystack payment."
                    );
                }


                /*
                 * Keep the order ID/reference locally so
                 * the success/callback page can retrieve it
                 * later if needed.
                 */

                localStorage.setItem(
                    "kwiQeatPendingPayment",
                    JSON.stringify({

                        orderId:
                            order.id,

                        reference:
                            paymentResponse.reference,

                        email:
                            customer.email
                    })
                );


                /*
                 * Redirect customer to Paystack's
                 * hosted checkout page.
                 */

                window.location.href =
                    paymentResponse.authorization_url;

                return;
            }


            throw new Error(
                "Unsupported payment method."
            );

        } catch (error) {

            console.error(
                "Checkout error:",
                error
            );

            alert(
                error.message ||
                "Unable to place your order. Please try again."
            );

            if (submitButton) {

                submitButton.disabled = false;

                submitButton.textContent =
                    originalButtonText ||
                    "Place Order";
            }
        }
    }
);


// =====================================
// INITIALIZE
// =====================================

if (!cart.length) {

    alert("Your cart is empty.");

    window.location.href =
        "cart.html";

} else {

    renderCheckoutSummary();

    renderSavedAddresses();

    if (account) {

        document.getElementById(
            "fullName"
        ).value =
            account.name || "";

        document.getElementById(
            "phone"
        ).value =
            account.phone || "";

        document.getElementById(
            "email"
        ).value =
            account.email || "";
    }
}
