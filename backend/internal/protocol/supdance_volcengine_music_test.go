package protocol

import (
	"context"
	"net/url"
	"os"
	"reflect"
	"testing"
)

func TestSupdanceVolcengineMusicManifest(t *testing.T) {
	data, err := os.ReadFile("../../../supdance/plugins/supdance-volcengine-music/manifest.json")
	if err != nil {
		t.Fatal(err)
	}
	adapter, err := LoadManifest(data)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	if meta := adapter.Metadata(); meta.Enabled || !meta.DetachedPolling || meta.IdempotentCreate {
		t.Fatalf("unexpected music execution policy: %+v", meta)
	}
	for _, tc := range []struct {
		name string
		req  GenerationRequest
		body map[string]any
	}{
		{
			name: "prompt",
			req:  GenerationRequest{Model: "v5.0", Prompt: " 清晨的原创流行曲 "},
			body: map[string]any{"ModelVersion": "v5.0", "VodFormat": "mp3", "Prompt": "清晨的原创流行曲"},
		},
		{
			name: "lyrics",
			req: GenerationRequest{Model: "v5.0", Prompt: "原创歌词一段",
				Extra: map[string]any{"mode": "custom", "lyrics": "原创歌词一段"}},
			body: map[string]any{"ModelVersion": "v5.0", "VodFormat": "mp3", "Lyrics": "原创歌词一段"},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			spec, err := adapter.BuildCreate(ctx, RequestContext{Request: tc.req})
			if err != nil {
				t.Fatal(err)
			}
			query := url.Values(spec.Query)
			if spec.Path != "/" || spec.Method != "POST" || query.Get("Action") != "GenSongV4" ||
				query.Get("Version") != "2024-08-12" || spec.Auth.Type != "volcengine-v4" ||
				spec.Auth.Service != "imagination" || spec.Auth.Region != "cn-beijing" || !reflect.DeepEqual(spec.Body, tc.body) {
				t.Fatalf("unexpected create spec: %+v", spec)
			}
		})
	}

	created, err := adapter.ParseCreate(ctx, []byte(`{"Code":0,"Result":{"TaskID":"song-task"}}`))
	if err != nil || created.TaskID != "song-task" || created.Status != StatusPending {
		t.Fatalf("unexpected create receipt: %+v %v", created, err)
	}
	poll := PollContext{TaskID: created.TaskID}
	spec, err := adapter.BuildPoll(ctx, poll)
	if err != nil || url.Values(spec.Query).Get("Action") != "QuerySong" || !reflect.DeepEqual(spec.Body, map[string]any{"TaskID": created.TaskID}) {
		t.Fatalf("unexpected poll spec: %+v %v", spec, err)
	}
	for _, tc := range []struct {
		payload string
		status  Status
	}{
		{`{"Code":0,"Result":{"TaskID":"song-task","Status":0}}`, StatusPending},
		{`{"Code":0,"Result":{"TaskID":"song-task","Status":1}}`, StatusProcessing},
		{`{"Code":0,"Result":{"TaskID":"song-task","Status":2,"SongDetail":{"AudioUrl":"https://media.example/song.mp3"}}}`, StatusSucceeded},
		{`{"Code":0,"Result":{"TaskID":"song-task","Status":3,"FailureReason":{"Code":300061,"Msg":"Rejected"}}}`, StatusFailed},
		{`{"Code":401,"Message":"Unauthorized"}`, StatusFailed},
		{`{"Code":0,"Result":{"TaskID":"song-task","Status":99}}`, StatusFailed},
	} {
		state, err := adapter.ParsePoll(ctx, poll, []byte(tc.payload))
		if err != nil || state.TaskID != created.TaskID || state.Status != tc.status {
			t.Fatalf("unexpected poll for %s: %+v %v", tc.payload, state, err)
		}
		if tc.status == StatusSucceeded && (state.Result == nil || len(state.Result.Audios) != 1 ||
			state.Result.Audios[0].URL != "https://media.example/song.mp3" || !state.Result.Audios[0].Ephemeral) {
			t.Fatalf("unexpected audio result: %+v", state.Result)
		}
	}
}
