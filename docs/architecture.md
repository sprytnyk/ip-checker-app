# IP lookup

The [home screen](../src/app/index.tsx) owns text input, scrolling and rendering.
[useLookup](../src/hooks/use-lookup.ts) chooses the visible result and the target of
a refresh. It connects the workflows to React, the API client and local history.
Each mounted screen owns its pending requests and history. Only the stateless API
client is shared.

## Where to make a change

| Change                                              | Start here                                                                                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Add a field to the location card                    | Define the app field in [ip.ts](../src/lib/ip.ts), map the response in [api.ts](../src/lib/api.ts), then render it in the card.                              |
| Adapt to a renamed server field or change a timeout | [api.ts](../src/lib/api.ts) owns request URLs, DNS probes, response mapping and HTTP errors.                                                                 |
| Change when a search goes into history              | [search.ts](../src/lookup/search.ts) records successful searches and skips retries.                                                                          |
| Change history ordering or limits                   | [history.ts](../src/lookup/history.ts) owns the current list and applies edits in order.                                                                     |
| Replace SQLite                                      | [useLookupHistory](../src/hooks/use-lookup-history.ts) reads and writes the JSON array under `lookup-history`.                                               |
| Change when to recheck the device                   | [refresh.ts](../src/lookup/refresh.ts) decides when to refresh. [useMyIp](../src/hooks/use-my-ip.ts) subscribes to native events.                            |
| Change how the device checks run together           | [device.ts](../src/lookup/device.ts) starts location and DNS together. The primary location ends the spinner and determines which other IP version to check. |

## Request lifetime

Device checks and manual searches each track their own latest run. Returning home
invalidates the search while keeping the device result available. Older requests
can finish, but their results cannot update the screen or history. This keeps
cancellation simple at the cost of allowing those requests to use the network
until they finish or time out.

## Tests

Run `node --test tests/*.test.mjs` from the project root with Node 26.
The tests supply local responses, controlled promises and timestamps to the same
functions used by the hooks. They require no device, SQLite database or network.
Keep React and Expo imports out of `src/lookup/` so new workflows can be tested
the same way.
