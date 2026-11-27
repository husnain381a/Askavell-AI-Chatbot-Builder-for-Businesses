import { AppError } from "../errors";
import { id } from "../validation";
import { runtime } from "./db";

export type Widget = {
  botId: string;
  origins: string[];
  epoch: number;
  integrationEpoch: number;
  config: {
    name: string;
    greeting: string;
    theme: "dark" | "light";
    position: "left" | "right";
  };
};
export async function widgetInfo(widgetId: string, action = "resolve") {
  if (!id.safeParse(widgetId).success) throw new AppError("unavailable");
  return runtime<Widget>(action, { channel: "widget_lookup", widgetId });
}
