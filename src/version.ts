// The version from plugin.json, bundled for the feedback log and issue title.
import plugin from "../plugin.json" with { type: "json" };

export const PLUGIN_VERSION: string = plugin.version;
