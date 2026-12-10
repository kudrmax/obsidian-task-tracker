#!/bin/sh
# Refuses BRAT's update-all: it updates every plugin of Max's and runs into GitHub's API limit. Install with `npm run install-mac`.
if grep -qiE 'checkForUpdatesAndUpdate|checkForPluginUpdates|updateAllPlugins' ; then
	echo "Blocked: BRAT update-all is forbidden. Update only this plugin: npm run install-mac (CLAUDE.md, «Releasing»)." >&2
	exit 2
fi
exit 0
