package music

import (
	"encoding/json"
	"testing"
)

func TestMusicLyricAlignmentKeepsRepeatedRefrainsOnTheirOwnClocks(t *testing.T) {
	var input whisperLyrics
	err := json.Unmarshal([]byte(`{"result":{"language":"zh"},"transcription":[
		{"text":"雪來","offsets":{"from":5000,"to":7100},"tokens":[{"text":"雪","t_dtw":532,"id":123},{"text":"來","t_dtw":606,"id":124,"offsets":{"to":6760}}]},
		{"text":"燈亮","offsets":{"from":9000,"to":11000},"tokens":[{"text":"燈","t_dtw":911,"id":125},{"text":"亮","t_dtw":990,"id":126,"offsets":{"to":10650}}]},
		{"text":"雪來","offsets":{"from":17000,"to":18900},"tokens":[{"text":"雪","t_dtw":1730,"id":123},{"text":"來","t_dtw":1806,"id":124,"offsets":{"to":18600}}]}
	]}`), &input)
	if err != nil {
		t.Fatal(err)
	}
	cues, err := alignLyricTranscript("[Verse]\n雪来\n灯亮\n[Chorus]\n雪来", input, 21000)
	if err != nil || len(cues) != 3 {
		t.Fatalf("cues = %+v, %v", cues, err)
	}
	if cues[0] != (LyricCue{Text: "雪来", StartMs: 5320, EndMs: 6760}) ||
		cues[1].StartMs != 9110 || cues[2].StartMs != 17300 {
		t.Fatalf("cues drifted from the original vocals: %+v", cues)
	}
	if cues, err := alignLyricTranscript("Unrelated verses", input, 21000); err == nil || len(cues) != 0 {
		t.Fatalf("low-confidence lyrics accepted: %+v, %v", cues, err)
	}
	if cues, err := alignLyricTranscript("", input, 21000); err != nil || len(cues) != 3 || cues[0].Text != "雪來" {
		t.Fatalf("prompt-only song lost recognized lyrics: %+v, %v", cues, err)
	}
}
