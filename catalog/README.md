# Hermes Office

Give your agents a shared 3D office in Hermes Desktop. Send a task to a desk, answer a raised hand in chat and open the parcel when the work is ready.

## Get started

Install **hermes-office** from Hermes Market or run the following command.

```sh
hermes plugins install hermes-office --enable
```

Run **Reload desktop plugins** from the command palette, then open **Office** in the sidebar. If the room is empty, create an agent in **Agents**.

- Select a nameplate, type a task and press **Send**. Double-click the nameplate to open the chat.
- Tap an agent to pet them, drag an idle agent to move them or select the portrait beside the task box for a closer look.
- If a task is unconfirmed, check the chat before sending it again.

Use Hermes 0.21.6 or later with a current Desktop build. Older builds with a 512 KiB plugin limit cannot load Office. Without WebGL2, the illustrated view still supports tasks and movement.

## Data and permissions

Office uses the Desktop SDK to read agent profiles, avatars and chat previews. When you send a task, it opens or creates the selected agent’s chat and submits your prompt through your configured Hermes connection. It listens for session events and can read the transcript to confirm completion. You handle approval requests in chat.

Desktop plugin storage keeps the office layout and per-agent task records, including prompt text, session IDs and status. Office writes a prompt to your clipboard only when you select **copy task**.

The 3D models and renderer ship with the plugin. An avatar set to a remote image URL may load from that host. Office uses no separate AI service and collects no telemetry. It does not request credentials, run shell commands, start a background service or update itself.
