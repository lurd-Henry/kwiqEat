const pool = require("../config/database");
const paystack = require("../services/paystack.service");

exports.initializePayment = async (req, res) => {
    const client = await pool.connect();

    try {
        const { order_id } = req.body;

        if (!order_id) {
            return res.status(400).json({
                success: false,
                message: "Order ID is required."
            });
        }

        /*
         * Get the order directly from PostgreSQL.
         *
         * IMPORTANT:
         * We do NOT trust the amount sent by the frontend.
         */
        const orderResult = await client.query(
            `SELECT
                o.id,
                o.order_number,
                o.customer_id,
                o.total,
                o.payment_method,
                o.payment_status,
                u.email,
                u.full_name
             FROM orders o
             JOIN users u ON u.id = o.customer_id
             WHERE o.id = $1
               AND o.customer_id = $2`,
            [order_id, req.user.id]
        );

        if (!orderResult.rows.length) {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        const order = orderResult.rows[0];

        if (order.payment_method !== "paystack") {
            return res.status(400).json({
                success: false,
                message: "This order is not configured for Paystack."
            });
        }

        if (order.payment_status === "successful") {
            return res.status(400).json({
                success: false,
                message: "This order has already been paid."
            });
        }

        /*
         * Convert ₦ amount to kobo.
         *
         * ₦5,000 = 500,000 kobo
         */
        const amount = Math.round(Number(order.total) * 100);

        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order amount."
            });
        }

        /*
         * Create our own unique Paystack reference.
         */
        const reference =
            `KWQ-${order.order_number}-${Date.now()}`;

        const callbackUrl =
            `${process.env.FRONTEND_URL}/order-success.html`;

        /*
         * Store the pending payment before sending
         * the customer to Paystack.
         */
        await client.query(
            `INSERT INTO payments
                (order_id, reference, amount, method, status)
             VALUES
                ($1, $2, $3, 'paystack', 'pending')`,
            [
                order.id,
                reference,
                order.total
            ]
        );

        const payment = await paystack.initializeTransaction({
            email: order.email,
            amount,
            reference,
            callback_url: callbackUrl,
            metadata: {
                order_id: order.id,
                order_number: order.order_number,
                customer_id: order.customer_id
            }
        });

        return res.status(200).json({
            success: true,
            message: "Payment initialized.",
            payment: {
                authorization_url:
                    payment.data.authorization_url,

                access_code:
                    payment.data.access_code,

                reference:
                    payment.data.reference
            }
        });

    } catch (error) {
        console.error(
            "Paystack initialization error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Unable to initialize payment."
        });

    } finally {
        client.release();
    }
};


exports.verifyPayment = async (req, res) => {
    const client = await pool.connect();

    try {
        const { reference } = req.params;

        if (!reference) {
            return res.status(400).json({
                success: false,
                message: "Payment reference is required."
            });
        }

        const paymentResult = await client.query(
            `SELECT
                p.*,
                o.customer_id,
                o.total,
                o.order_number
             FROM payments p
             JOIN orders o ON o.id = p.order_id
             WHERE p.reference = $1
               AND o.customer_id = $2`,
            [
                reference,
                req.user.id
            ]
        );

        if (!paymentResult.rows.length) {
            return res.status(404).json({
                success: false,
                message: "Payment not found."
            });
        }

        const payment = paymentResult.rows[0];

        const verification =
            await paystack.verifyTransaction(reference);

        const transaction = verification.data;

        const expectedAmount =
            Math.round(Number(payment.amount) * 100);

        const paidAmount =
            Number(transaction.amount);

        const isSuccessful =
            transaction.status === "success";

        const amountMatches =
            paidAmount === expectedAmount;

        if (!isSuccessful || !amountMatches) {

            await client.query(
                `UPDATE payments
                 SET status = 'failed',
                     provider_response = $1,
                     updated_at = NOW()
                 WHERE reference = $2`,
                [
                    transaction,
                    reference
                ]
            );

            return res.status(400).json({
                success: false,
                message: "Payment could not be verified."
            });
        }

        await client.query("BEGIN");

        await client.query(
            `UPDATE payments
             SET status = 'successful',
                 provider_response = $1,
                 updated_at = NOW()
             WHERE reference = $2`,
            [
                transaction,
                reference
            ]
        );

        await client.query(
            `UPDATE orders
             SET payment_status = 'successful',
                 updated_at = NOW()
             WHERE id = $1`,
            [
                payment.order_id
            ]
        );

        await client.query("COMMIT");

        return res.status(200).json({
            success: true,
            message: "Payment verified successfully.",
            payment: {
                reference,
                status: "successful",
                amount: payment.amount,
                order_id: payment.order_id,
                order_number: payment.order_number
            }
        });

    } catch (error) {

        try {
            await client.query("ROLLBACK");
        } catch {}

        console.error(
            "Paystack verification error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Unable to verify payment."
        });

    } finally {
        client.release();
    }
};
