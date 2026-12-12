import { create } from "zustand";

import type { QueueTrack } from "../types";

/**
 * Cross-route preview state for homepage discovery cards.
 *
 * The cards are inspiration-centre assets: curated images and video *posters*
 * with a prompt and an original post. The public feed does not expose playable
 * media files, so this store deliberately does NOT pretend to play audio or
 * video. It opens a preview panel/lightbox that shows the asset, its prompt, its
 * credit and a link to the source — which is what the data actually supports.
 *
 * Nothing opens until the user activates a card.
 */

interface DiscoveryPreviewState {
    /** The collection being browsed, in display order. */
    list: QueueTrack[];
    index: number;
    currentId: string | null;
    open: boolean;

    openPreview: (track: QueueTrack, list?: QueueTrack[]) => void;
    close: () => void;
    next: () => void;
    previous: () => void;
}

export const useDiscoveryPreviewStore = create<DiscoveryPreviewState>((set, get) => ({
    list: [],
    index: -1,
    currentId: null,
    open: false,

    openPreview: (track, list) => {
        const nextList = list?.length ? list : [track];
        const index = Math.max(
            0,
            nextList.findIndex((item) => item.id === track.id),
        );
        set({ list: nextList, index, currentId: track.id, open: true });
    },

    close: () => set({ open: false }),

    next: () => {
        const { list, index } = get();
        if (!list.length) return;
        const nextIndex = (index + 1) % list.length;
        set({ index: nextIndex, currentId: list[nextIndex].id });
    },

    previous: () => {
        const { list, index } = get();
        if (!list.length) return;
        const nextIndex = (index - 1 + list.length) % list.length;
        set({ index: nextIndex, currentId: list[nextIndex].id });
    },
}));
