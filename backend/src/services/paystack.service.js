const PAYSTACK_BASE_URL = "https://api.paystack.co";

async function paystackRequest(endpoint, options = {}) {
    const response = await fetch(
        `${PAYSTACK_BASE_URL}${endpoint}`,
        {
            ...options,
            headers: {
                Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
                "Content-Type": "application/json",
                ...(options.headers || {})
            }
        }
    );

    const data = await response.json();

    if (!response.ok || !data.status) {
        const error = new Error(
            data.message || "Paystack request failed."
        );

        error.status = response.status;
        error.paystack = data;

        throw error;
    }

    return data;
}

async function initializeTransaction({
    email,
    amount,
    reference,
    callback_url,
    metadata
}) {
    return paystackRequest(
        "/transaction/initialize",
        {
            method: "POST",
            body: JSON.stringify({
                email,
                amount,
                reference,
                callback_url,
                metadata
            })
        }
    );
}

async function verifyTransaction(reference) {
    return paystackRequest(
        `/transaction/verify/${encodeURIComponent(reference)}`,
        {
            method: "GET"
        }
    );
}

module.exports = {
    initializeTransaction,
    verifyTransaction
};
