import * as apple from "./apple";
import * as google from "./google";
import { storeOf } from "./utils";
export const providers = { apple, google };
export const provider = (appId: string) => providers[storeOf(appId)];
