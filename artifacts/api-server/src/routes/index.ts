import { Router, type IRouter } from "express";
import healthRouter from "./health";
import transactionsRouter from "./transactions";
import productsRouter from "./products";
import dataRouter from "./data";

const router: IRouter = Router();

router.use(healthRouter);
router.use(transactionsRouter);
router.use(productsRouter);
router.use(dataRouter);

export default router;
