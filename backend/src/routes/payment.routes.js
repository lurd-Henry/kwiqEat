const express = require("express");

const router = express.Router();

const paymentController =
    require("../controllers/payment.controller");

const {
    authenticate,
    authorize
} = require("../middleware/auth.middleware");

router.use(authenticate);
router.use(authorize("customer"));

router.post(
    "/initialize",
    paymentController.initializePayment
);

router.get(
    "/verify/:reference",
    paymentController.verifyPayment
);

module.exports = router;
