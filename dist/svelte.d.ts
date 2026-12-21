import type { Action } from "svelte/action";
import type { AtlasState } from "./core";
import { type AtlasController, type AtlasOptions } from "./dom";
export interface AtlasActionOptions extends AtlasOptions {
    onReady?: (atlas: AtlasController) => void;
    onStateChange?: (state: AtlasState) => void;
}
export declare const atlas: Action<HTMLElement, AtlasActionOptions | undefined>;
