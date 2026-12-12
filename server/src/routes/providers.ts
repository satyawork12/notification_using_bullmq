import { Router, Request, Response } from "express";
import { getAllProviderModes, setProviderMode } from "../lib/redis";
import { channelSchema, updateProviderSchema } from "../schemas/notification";

const router = Router();

router.get("/", async (_req: Request, res: Response) => {
  const modes = await getAllProviderModes();
  res.json(modes);
});

router.put("/:channel", async (req: Request, res: Response) => {
  const channelCheck = channelSchema.safeParse(req.params.channel);
  if (!channelCheck.success) {
    res.status(400).json({ message: "Channel must be EMAIL or SMS" });
    return;
  }

  const bodyCheck = updateProviderSchema.safeParse(req.body);
  if (!bodyCheck.success) {
    res.status(400).json({ message: "Mode must be HEALTHY, SLOW, or FAIL_503" });
    return;
  }

  await setProviderMode(channelCheck.data, bodyCheck.data.mode);
  const modes = await getAllProviderModes();
  res.json(modes);
});

export default router;
