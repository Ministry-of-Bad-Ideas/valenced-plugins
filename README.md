# valenced-plugins

my valenced plugins. add this repository in valenced:

```
https://ministry-of-bad-ideas.github.io/valenced-plugins/index.json
```

| id | what |
| --- | --- |
| `vibing.a2dp-ctrl` | adds a `<device> · A2DP` entry to the android audio output picker |

## vibing.a2dp-ctrl notes

patches the getters for `AudioManagerStore`, and copies any bluetooth devices to add a variant that disables communication mode when selected
