package music

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/mozillazg/go-pinyin"
)

type LyricCue struct {
	Text    string `json:"text"`
	StartMs int64  `json:"startMs"`
	EndMs   int64  `json:"endMs"`
}

type whisperLyrics struct {
	Result        struct{ Language string } `json:"result"`
	Transcription []whisperLyricSegment     `json:"transcription"`
}

type whisperLyricSegment struct {
	Text    string              `json:"text"`
	Offsets whisperLyricOffsets `json:"offsets"`
	Tokens  []struct {
		Text    json.RawMessage     `json:"text"`
		Offsets whisperLyricOffsets `json:"offsets"`
		DTW     int64               `json:"t_dtw"`
		ID      int                 `json:"id"`
	} `json:"tokens"`
}

type whisperLyricOffsets struct{ From, To int64 }

type lyricSound struct {
	char       rune
	start, end int64
	phone      string
}

func AlignLyrics(ctx context.Context, binary, weights, wav, lyrics string, durationMs int64) ([]LyricCue, error) {
	if binary == "" || weights == "" {
		return nil, errors.New("local lyric alignment engine is not configured")
	}
	prefix := filepath.Join(filepath.Dir(wav), "lyrics-transcription")
	cmd := exec.CommandContext(ctx, binary, "-m", weights, "-f", wav, "-l", "auto", "-mc", "0",
		"-t", "1", "-ng", "-nfa", "-dtw", "small", "-ojf", "-of", prefix, "-np")
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("local vocal transcription: %w", err)
	}
	path := prefix + ".json"
	info, err := os.Stat(path)
	if err != nil || info.Size() > 8<<20 {
		return nil, errors.New("missing or oversized vocal transcript")
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var transcript whisperLyrics
	if err := json.Unmarshal(data, &transcript); err != nil {
		return nil, fmt.Errorf("decode vocal transcript: %w", err)
	}
	return alignLyricTranscript(lyrics, transcript, durationMs)
}

func lyricScore(written, heard lyricSound) int {
	if written.char == heard.char {
		return 5
	}
	if written.phone != "" && written.phone == heard.phone {
		return 3
	}
	return -3
}

// Whisper can split UTF-8 characters between adjacent tokens. Preserve the byte
// fragments until the whole segment can be decoded, retaining each token's clock.
func lyricTokenText(raw json.RawMessage) string {
	if len(raw) < 2 {
		return ""
	}
	if !utf8.Valid(raw) {
		return string(raw[1 : len(raw)-1])
	}
	var value string
	_ = json.Unmarshal(raw, &value)
	return value
}

func heardLyricSounds(segment whisperLyricSegment) []lyricSound {
	var text strings.Builder
	var times []lyricSound
	for _, token := range segment.Tokens {
		if token.ID >= 50257 || token.DTW < 0 {
			continue
		}
		value := lyricTokenText(token.Text)
		start := token.DTW * 10
		end := min(segment.Offsets.To, start+1700, max(start+180, token.Offsets.To))
		text.WriteString(value)
		for i := 0; i < len(value); i++ {
			times = append(times, lyricSound{start: start, end: max(start+1, end)})
		}
	}
	var result []lyricSound
	for index, char := range text.String() {
		if !unicode.IsLetter(char) && !unicode.IsNumber(char) {
			continue
		}
		sound := times[index]
		if len(result) != 0 {
			before := &result[len(result)-1]
			if sound.start > before.start {
				before.end = min(before.end, sound.start)
			}
		}
		sound.char = unicode.ToLower(char)
		result = append(result, sound)
	}
	return result
}

func lyricLines(lyrics string) []string {
	var result []string
	for _, line := range strings.Split(lyrics, "\n") {
		line = strings.TrimSpace(line)
		for strings.HasPrefix(line, "[") {
			end := strings.IndexByte(line, ']')
			if end < 0 {
				break
			}
			line = strings.TrimSpace(line[end+1:])
		}
		if strings.IndexFunc(line, unicode.IsLetter) >= 0 {
			result = append(result, line)
		}
	}
	return result
}

func alignLyricTranscript(lyrics string, transcript whisperLyrics, durationMs int64) ([]LyricCue, error) {
	var heard []lyricSound
	var recognized []LyricCue
	for _, segment := range transcript.Transcription {
		sounds := heardLyricSounds(segment)
		line := strings.TrimSpace(segment.Text)
		if len(sounds) < 2 || line == "" || sounds[len(sounds)-1].start-sounds[0].start < 100 {
			continue
		}
		if len(heard) != 0 && sounds[0].start < heard[len(heard)-1].start {
			continue
		}
		heard = append(heard, sounds...)
		recognized = append(recognized, LyricCue{Text: line, StartMs: sounds[0].start, EndMs: sounds[len(sounds)-1].end})
	}
	if len(heard) < 2 || len(heard) > 9000 {
		return nil, errors.New("insufficient usable vocal timestamps")
	}
	lines := lyricLines(lyrics)
	if len(lines) == 0 {
		return boundedLyricCues(recognized, durationMs)
	}
	var written []lyricSound
	var ends []int
	for _, line := range lines {
		for _, char := range line {
			if unicode.IsLetter(char) || unicode.IsNumber(char) {
				written = append(written, lyricSound{char: unicode.ToLower(char)})
			}
		}
		ends = append(ends, len(written))
	}
	if len(written) > 4000 || len(ends) > 300 {
		return nil, errors.New("lyrics exceed the alignment limit")
	}
	if transcript.Result.Language == "zh" {
		pronunciations := map[rune]string{}
		args := pinyin.NewArgs()
		for _, words := range [][]lyricSound{written, heard} {
			for i := range words {
				char := words[i].char
				phone, cached := pronunciations[char]
				if !cached {
					if values := pinyin.SinglePinyin(char, args); len(values) != 0 {
						phone = values[0]
					}
					pronunciations[char] = phone
				}
				words[i].phone = phone
			}
		}
	}
	matches := matchLyricSounds(written, heard)
	var cues []LyricCue
	offset, total := 0, 0
	for line, end := range ends {
		start := offset
		offset = end
		first, last, count := -1, -1, 0
		for index, match := range matches[start:end] {
			if match < 0 || lyricScore(written[start+index], heard[match]) <= 0 {
				continue
			}
			if first < 0 {
				first = match
			}
			last, count = match, count+1
		}
		if count == 0 || count*2 < end-start || last-first+1 > 2*(end-start)+4 {
			continue
		}
		total += count
		if lead := matches[start]; lead >= 0 && heard[first].start-heard[lead].start <= 500 {
			first = lead
		}
		if tail := matches[end-1]; tail >= 0 && heard[tail].start-heard[last].start <= 500 {
			last = tail
		}
		cues = append(cues, LyricCue{Text: lines[line], StartMs: heard[first].start, EndMs: heard[last].end})
	}
	// Generated songs can change or drop a line. Publish only evidenced cues
	// when both the line coverage and the written-syllable coverage are high.
	if len(cues)*4 < len(lines)*3 || total*100 < len(written)*65 {
		return nil, errors.New("insufficient overall vocal match")
	}
	return boundedLyricCues(cues, durationMs)
}

// Global monotonic matching keeps repeated refrains attached to distinct
// occurrences, even when recognition inserts ad-libs or drops syllables.
func matchLyricSounds(written, heard []lyricSound) []int {
	const gap = -2
	width := len(heard) + 1
	path := make([]byte, (len(written)+1)*width)
	previous, row := make([]int, width), make([]int, width)
	for i := range previous {
		previous[i] = i * gap
	}
	for i, word := range written {
		row[0] = (i + 1) * gap
		for j, sound := range heard {
			diagonal, up, left := previous[j]+lyricScore(word, sound), previous[j+1]+gap, row[j]+gap
			value, direction := diagonal, byte(0)
			if up > value {
				value, direction = up, 1
			}
			if left > value {
				value, direction = left, 2
			}
			row[j+1], path[(i+1)*width+j+1] = value, direction
		}
		previous, row = row, previous
	}
	matches := make([]int, len(written))
	for i := range matches {
		matches[i] = -1
	}
	for i, j := len(written), len(heard); i > 0 && j > 0; {
		switch path[i*width+j] {
		case 1:
			i--
		case 2:
			j--
		default:
			matches[i-1] = j - 1
			i, j = i-1, j-1
		}
	}
	return matches
}

func boundedLyricCues(cues []LyricCue, durationMs int64) ([]LyricCue, error) {
	for i := range cues {
		cue := &cues[i]
		if i+1 < len(cues) {
			cue.EndMs = min(cue.EndMs, cues[i+1].StartMs)
		}
		if durationMs > 0 {
			cue.EndMs = min(cue.EndMs, durationMs)
		}
		if cue.StartMs < 0 || cue.EndMs <= cue.StartMs {
			return nil, errors.New("inconsistent vocal cue boundaries")
		}
	}
	return cues, nil
}
