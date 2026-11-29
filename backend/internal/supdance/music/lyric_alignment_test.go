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

func TestMusicLyricAlignmentKeepsVerifiedCuesWhenSungLyricsDiverge(t *testing.T) {
	var transcript whisperLyrics
	if err := json.Unmarshal([]byte(`{"result":{"language":"zh"},"transcription":[
		{"text":"雪來","offsets":{"from":5000,"to":6900},"tokens":[{"text":"雪","t_dtw":532,"id":123},{"text":"來","t_dtw":606,"id":124,"offsets":{"to":6760}}]},
		{"text":"燈亮","offsets":{"from":9000,"to":11000},"tokens":[{"text":"燈","t_dtw":911,"id":125},{"text":"亮","t_dtw":990,"id":126,"offsets":{"to":10650}}]},
		{"text":"春風","offsets":{"from":13000,"to":14800},"tokens":[{"text":"春","t_dtw":1310,"id":127},{"text":"風","t_dtw":1380,"id":128,"offsets":{"to":14200}}]},
		{"text":"花開","offsets":{"from":17000,"to":18900},"tokens":[{"text":"花","t_dtw":1730,"id":129},{"text":"開","t_dtw":1806,"id":130,"offsets":{"to":18600}}]},
		{"text":"啦啦吶","offsets":{"from":23000,"to":25000},"tokens":[{"text":"啦","t_dtw":2310,"id":131},{"text":"啦","t_dtw":2400,"id":131},{"text":"吶","t_dtw":2450,"id":132,"offsets":{"to":24900}}]}
	]}`), &transcript); err != nil {
		t.Fatal(err)
	}

	cues, err := alignLyricTranscript("[Verse]\n雪来\n灯亮\n春风\n花开\n[Outro]\n飞鸟", transcript, 26000)
	if err != nil || len(cues) != 4 {
		t.Fatalf("expected all four evidenced lines, got %+v, %v", cues, err)
	}
	if cues[0].StartMs != 5320 || cues[3] != (LyricCue{Text: "花开", StartMs: 17300, EndMs: 18600}) {
		t.Fatalf("unmatched tail affected the vocal timings: %+v", cues)
	}
	if cues, err := alignLyricTranscript("雪来\n灯亮\n飞鸟\n田野", transcript, 26000); err == nil || len(cues) != 0 {
		t.Fatalf("low-coverage input was published as aligned: %+v, %v", cues, err)
	}
}
