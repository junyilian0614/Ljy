import { Router, type IRouter } from "express";
import healthRouter from "./health";
import transactionsRouter from "./transactions";
import productsRouter from "./products";
import dataRouter from "./data";
import shippingSettingsRouter from "./shipping-settings";
import shippingBatchesRouter from "./shipping-batches";
import storageRouter from "./storage";
import invoicesRouter from "./invoices";

const router: IRouter = Router();

router.use(healthRouter);
router.use(transactionsRouter);
router.use(productsRouter);
router.use(dataRouter);
router.use(shippingSettingsRouter);
router.use(shippingBatchesRouter);
router.use(storageRouter);
router.use(invoicesRouter);

export default router;
