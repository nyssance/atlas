import type { AtlasController } from "./dom";
export interface AtlasOverviewState {
    scale: number;
    padding: number;
    contentHeight: number;
    regions: {
        id: string;
        width: number;
        label: string;
        movable: boolean;
    }[];
}
export interface AtlasReorder {
    id: string;
    /** The region's new place in `order`. */
    index: number;
    /** Every region ID, in the order the move asks for. */
    order: string[];
}
/** Where on a thumbnail a dragged one lands: either side in layout direction, or in its place. */
export type AtlasDropZone = "start" | "end" | "swap";
export interface AtlasDrop {
    from: string;
    to: string;
    zone: AtlasDropZone;
}
export interface AtlasDropOptions {
    /** The zones `to` offers while `from` is dragged. A thumbnail that offers none is no destination. */
    zones: (from: string, to: string) => readonly AtlasDropZone[];
    /** The host changes its own layout; Atlas animates every surface to where it lands. */
    onDrop: (drop: AtlasDrop) => void;
    /** Text shown over the zone under the pointer. */
    label?: (zone: AtlasDropZone) => string;
}
export interface AtlasOverviewOptions {
    label?: string;
    /** Visual panels when navigation uses separate snap markers. */
    regions?: string;
    regionLabel?: (id: string) => string;
    /** Host decorations may observe geometry without owning transforms. */
    onChange?: (state: AtlasOverviewState | null) => void;
    renderOverlay?: boolean;
    /** A host footer outside the Atlas root, such as a business status bar. */
    footer?: HTMLElement | null | (() => HTMLElement | null);
    /** Thumbnails can be dragged to a new place. `true` moves the region element; a host that
     * renders the regions passes a function and reorders its own data. */
    reorder?: boolean | ((move: AtlasReorder) => void);
    /** Thumbnails can be dropped on one another, for layouts a plain order does not describe:
     * trading two places, or joining another region's screen on one side. Not with `reorder`. */
    drop?: AtlasDropOptions;
}
/** Live thumbnails reuse the mounted track, never screenshots or duplicate views. */
export declare function createOverview(controller: AtlasController, options: () => boolean | AtlasOverviewOptions): {
    enabled: () => boolean;
    update(): void;
    enter: () => void;
    exit: (id?: string) => void;
    toggle(): void;
    getState: () => AtlasOverviewState | null;
    subscribe(listener: (state: AtlasOverviewState | null) => void): () => void;
    dispose(): void;
};
