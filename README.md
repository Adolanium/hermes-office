# Hermes Office

A shared 3D office for your agents in **Hermes Desktop**. Give an agent a task, watch for a raised hand, and open the finished work right at its desk.

![Hermes Desktop showing six winged agents in a sunlit office. Atlas is selected in the task bar and a tabby is sleeping between the desks.](assets/office.png)

## Install

Run this on the machine where you use Hermes Desktop. You’ll need Hermes 0.21.6 or later and a current version of Desktop.

```sh
hermes plugins install Adolanium/hermes-office/catalog --enable
```

Restart Hermes Desktop or run **Reload desktop plugins** from the command palette. Select **Office** in the sidebar or search for **Open office floor**. If the room is empty, create your first agent in **Agents**.

<details>
<summary>Hermes Market, updates and manual installation</summary>

- **Hermes Market** · Search for **hermes-office** under **Plugins** or run `hermes plugins install hermes-office --enable`. The reviewed catalog version can lag behind the GitHub version.
- **Updates** · Run `hermes plugins update hermes-office` and reload Desktop plugins. For a Market install, this follows the reviewed catalog version.
- **Manual installation** · Put [plugin.js](plugin.js) in a folder named `hermes-office` under your Desktop plugin directory. On Windows the default folder is `%USERPROFILE%\AppData\Local\hermes\desktop-plugins\hermes-office`. Reload Desktop plugins.
- **Switching installation methods** · Keep one copy. Back up any manual installation and move its folder out of the Desktop plugin directory before switching. Keep your plugin settings.
- **Missing sidebar entry** · Check **Settings → Plugins** for your agent, or **Capabilities → Plugins** in the classic interface. In classic Desktop, create agents in **Bot Mode**.

</details>

## Send a task

1. Select an agent’s **nameplate** or pick a name in the bottom bar.
2. Type a task and press **Send**. An envelope flies to the desk. The task goes into that agent’s existing chat.
3. Watch the desk or the header. Double-click a nameplate to open the conversation at any time.

| At the desk | What to do |
| --- | --- |
| **Raised hand** | Open the question and respond in chat. Requests for approval stay in your hands. |
| **Parcel** | Select the parcel or the **has news** notice to read the result. A confirmed completion also earns the agent a star. |
| **Needs attention** | Select the notice to find the desk. If a task is unconfirmed, check the chat before resending it. You can copy or dismiss the pending task from the bottom bar. |

## Meet the team

| Office at night | Agent portrait |
| --- | --- |
| [![Night preview with a parcel for Nova and Pip raising a hand to ask a question.](assets/office-night.png)](assets/office-night.png) | [![Atlas in a winged helmet and blue tunic on the rotating portrait stand in Hermes Desktop.](assets/agent-portrait.png)](assets/agent-portrait.png) |
| The preview shows a simulated question from Pip and a delivery from Nova. | Click the avatar next to the name picker. Drag to rotate the model or use the left and right arrows. Press **Esc** to return to your draft. |

Tap an agent to pet them, hold to let them sleep, or drag an idle agent around the room. Select **back to desk** at their workstation to bring them home. The cat sleeps wherever it likes.

With focus on the office floor, use the **arrow keys** to move the selected idle agent. Hold **Shift** for a larger step. Press **P** to pet them or **Enter** to open their chat.

## Data and permissions

Office uses the Desktop SDK to read agent profiles, avatars and chat previews. When you send a task, it opens or creates the selected agent’s chat and submits your prompt through your configured Hermes connection. It listens for session events and can read the transcript to confirm completion. You handle approval requests in chat.

Desktop plugin storage keeps the office layout and per-agent task records, including prompt text, session IDs and status. Office writes a prompt to your clipboard only when you select **copy task**.

The 3D models and renderer ship with the plugin. An avatar set to a remote image URL may load from that host. Office uses no separate AI service and collects no telemetry. It does not request credentials, run shell commands, start a background service or update itself.

## Compatibility

Office uses your existing agent profiles, colors and chat history. It reads saved personalities and furniture placements without overwriting them. The room adapts to the size of your team and scrolls in smaller windows.

The plugin bundles Three.js, models and textures in a single file. Desktop supplies React and the Hermes SDK. Older Desktop builds with a 512 KiB plugin limit cannot load the bundle.

If WebGL2 is unavailable, the illustrated office still supports tasks and agent movement. If the graphics context drops, your draft and active task session stay open while the 3D view recovers.

[Development, preview and packaging](docs/development.md) · [MIT license](LICENSE)
