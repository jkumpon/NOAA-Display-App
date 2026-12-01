# NOAA Display App — V1.1

A personal NOAA/National Weather Service forecast viewer for Meta Ray-Ban Display. No dependencies or API keys required at present.

## Start in PyCharm (Windows)

Extract the ZIP directly into the project directory, so index.html and server.py are next to each other. Open that project in PyCharm. Open server.py, right-click and select Run 'server' (Python 3.10+). Alternatively, open PyCharm Terminal and run `python server.py`. Leave the server running. Open http://localhost:8000 in Chrome. Start the Meta Ray-Ban Display Simulator extension on that tab and use its D-pad or your keyboard.

## Controls

- Right/Left: next/previous NOAA forecast period (does not wrap).
- Enter (pinch/select): open favorites. Left/Right: move selection. Enter: choose. Escape/Backspace: dismiss menu.
- Up and Down: reserved (no action), for future radar and hourly forecast views.
- On error: reopen the app to retry, or select another favorite. Clickable navigation also works in desktop Chrome.
- Binghamton is default each launch; Eagle Bay is the second favorite.

## Data

NWS API: https://www.weather.gov/documentation/services-web-api
The app resolves each location using `/points`, then requests the returned 12-hour forecast URL. It skips expired periods, requests fresh data on launch, on returning from a hidden webview (a proxy for reopening), and when changing location. There is no periodic refresh or automatic retry. It retains the last successful forecast locally as a labeled fallback while loading or if the request fails. Original NOAA API images are used when available, then approximate matching legacy NOAA site images. If both fail, a dash appears rather than an invented forecast graphic. Website and API wording/imagery can differ. This is a forecast viewer, not an emergency alert service.

`server.py` is a local development proxy, with no timed forecast cache and a fixed list of allowed locations. It sets an application User-Agent. Optionally set the environment variable `NOAA_USER_AGENT` to an identifying application name and contact address as recommended by NWS. It only listens on loopback. The app attempts direct API access if the local proxy is unavailable. Direct browser API access, actual hardware reopening events, and gesture behavior require live verification. Returning to the Chrome tab also counts as reopening. For production, verify direct API requests and deploy an HTTPS proxy if needed; static GitHub Pages cannot run server.py. No production hosting configuration is included.

To add favorites, update locations.js and the LOCATIONS dictionary in server.py to match. No GitHub upload is necessary for local testing.
