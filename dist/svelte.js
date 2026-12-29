import"./chunk-ka1sq4j5.js";
import {
  createAtlas2
} from "./chunk-3dbs761f.js";
import"./chunk-38rw0hwj.js";

// src/svelte.ts
import { untrack } from "svelte";
var atlas = (node, initial = {}) => {
  let options = initial;
  const controller = untrack(() => createAtlas2(node, options));
  options.onReady?.(controller);
  options.onStateChange?.(controller.getState());
  const stop = controller.subscribe((state) => options.onStateChange?.(state));
  return {
    update(next = {}) {
      options = next;
      untrack(() => controller.update(next));
    },
    destroy() {
      stop();
      controller.destroy();
    }
  };
};
export {
  atlas
};
