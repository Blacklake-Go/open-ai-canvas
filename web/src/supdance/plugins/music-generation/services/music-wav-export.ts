import { parseAudioSampleRate } from "@/lib/audio-sample-rate";
import { probeMediaDurationMs } from "@/lib/media-metadata";
import { resourceIdFromStorageKey } from "@/services/api/resources";
import { startBrowserDownload } from "@/services/browser-download";
import { assertEditableAudio, encodeTrimWav } from "../components/music-trim-audio";
import type { MusicOutput } from "./music-api";
import { readMusicTrimSource } from "./music-trim-source";

export async function exportMusicWav(output: Pick<MusicOutput, "audioUrl" | "storageKey" | "adminResourceId" | "durationMs">, title: string, signal: AbortSignal) {
    const storageKey = output.adminResourceId ? undefined : output.storageKey;
    const source = output.audioUrl || "";
    let file: Blob;
    try {
        file = await readMusicTrimSource(source, storageKey, signal, false);
    } catch (error) {
        if (signal.aborted || error instanceof RangeError || !resourceIdFromStorageKey(storageKey)) throw error;
        file = await readMusicTrimSource(source, storageKey, signal, true);
    }
    signal.throwIfAborted();

    const bytes = await file.arrayBuffer();
    const header = new DataView(bytes);
    let wav = file;
    if (header.byteLength < 44 || header.getUint32(0) !== 0x52494646 || header.getUint32(8) !== 0x57415645) {
        const sampleRate = parseAudioSampleRate(new Uint8Array(bytes)) ?? 44100;
        const durationMs = output.durationMs || (await probeMediaDurationMs(new File([file], "track", { type: "audio/unknown" })));
        if (durationMs) assertEditableAudio({ length: Math.ceil((durationMs * sampleRate) / 1000), numberOfChannels: 2 });
        signal.throwIfAborted();
        const audio = await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(bytes);
        signal.throwIfAborted();
        assertEditableAudio(audio);
        wav = encodeTrimWav(audio, 0, audio.length);
    }
    signal.throwIfAborted();
    const href = URL.createObjectURL(wav.type === "audio/wav" ? wav : new Blob([wav], { type: "audio/wav" }));
    try {
        startBrowserDownload(href, title + ".wav");
    } finally {
        // Mobile browsers may hand the download to their file manager after the click.
        setTimeout(() => URL.revokeObjectURL(href), 30_000);
    }
}
