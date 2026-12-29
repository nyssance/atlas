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
