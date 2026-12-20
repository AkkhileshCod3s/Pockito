<div align="center">
 
<img src="pockito-readme/banner.svg" alt="Pockito: a tiny pet that lives on your desktop" width="100%">
 
<br>
 
<img alt="Electron" src="https://img.shields.io/badge/Electron-2F86E0?style=for-the-badge&logo=electron&logoColor=white">
<img alt="Vite" src="https://img.shields.io/badge/Vite-F4A75E?style=for-the-badge&logo=vite&logoColor=white">
<img alt="Three.js" src="https://img.shields.io/badge/Three.js-1F1F1F?style=for-the-badge&logo=threedotjs&logoColor=white">
<img alt="Groq" src="https://img.shields.io/badge/Groq_AI-F08C98?style=for-the-badge">
<img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-4FC1F0?style=for-the-badge">
 
<br><br>
 
[**Pets**](#meet-the-pets) &nbsp;&nbsp; [**Notch panel**](#the-notch-panel) &nbsp;&nbsp; [**Quick controls**](#quick-controls-wi-fi-bluetooth-and-more) &nbsp;&nbsp; [**AI chat**](#chat-with-your-pet) &nbsp;&nbsp; [**Get started**](#get-started) &nbsp;&nbsp; [**Structure**](#project-structure) &nbsp;&nbsp; [**Credits**](#credits)
 
<img src="pockito-readme/divider.svg" alt="" width="70%">
 
</div>
 
## Meet Pockito
 
Pockito is a desktop pet that lives right on your screen. Pick a pet, let it wander along the bottom of your display while you work, and talk to it when you want company or a hint.
 
It comes with two parts:
 
- **The pet.** A 3D character (built with Three.js) that walks, sleeps, waves, dances and reacts to you.
- **The notch.** A glass control panel at the top of your screen with music controls, quick toggles, notes, search, a file shelf, a task manager and more.
 
On top of that there is an **optional AI chat** powered by free Groq models. Nothing is sent anywhere until you turn it on and ask.
 
<br>
 
## Contents
 
- [Meet the pets](#meet-the-pets)
- [Living on your desktop](#living-on-your-desktop)
- [The notch panel](#the-notch-panel)
- [Quick controls: Wi-Fi, Bluetooth and more](#quick-controls-wi-fi-bluetooth-and-more)
- [Chat with your pet](#chat-with-your-pet)
- [Give Pockito a brain](#give-pockito-a-brain)
- [Settings](#settings)
- [Get started](#get-started)
- [Scripts](#scripts)
- [Build and release](#build-and-release)
- [Project structure](#project-structure)
- [How it works](#how-it-works)
- [Platform support](#platform-support)
- [Privacy](#privacy)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Credits](#credits)
- [License](#license)
 
<br>
 
## Meet the pets
 
Six pets to choose from. Switch any time from the tray menu, the right-click menu next to the pet, or Settings.
 
<table align="center">
  <tr>
    <td align="center" width="190"><img src="pockito-readme/pets/rabbit.png" alt="Bunny" height="150"><br><b>Bunny</b></td>
    <td align="center" width="190"><img src="pockito-readme/pets/duckling.png" alt="Duckling" height="150"><br><b>Duckling</b></td>
    <td align="center" width="190"><img src="pockito-readme/pets/fish.png" alt="Blue Fish" height="150"><br><b>Blue Fish</b></td>
    <td align="center" width="190"><img src="pockito-readme/pets/wolf.png" alt="Wolf" height="150"><br><b>Wolf</b></td>
    <td align="center" width="190"><img src="pockito-readme/pets/guinea-pig.png" alt="Guinea pig" height="150"><br><b>Guinea pig</b></td>
  </tr>
</table>
 
<p align="center">…and the <b>Wraith</b>, a glowing-eyed ghost for desks with a darker mood.</p>
 
Every pet has its own name that you choose (up to 16 characters, any language), its own face and its own set of expressions.
 
<br>
 
## Living on your desktop
 
| Feature | What it does |
| :--- | :--- |
| **Auto walk** | Your pet wanders along the bottom of the screen. Adjust the speed or turn it off. |
| **Personality** | Pets pick their own idle behaviours, so they never loop the same animation. |
| **Emotes** | Floating hearts, sparkles, notes, question marks, sweat drops and sleepy Zs. |
| **Falls asleep** | After a quiet spell (never, 2, 5 or 15 minutes) your pet dozes off. Move the mouse to wake it. |
| **Follows your cursor** | Pets notice and react to the pointer. |
| **Right-click menu** | Chat with your pet (when AI is on) or switch to the next pet. |
| **Tray menu** | Show or hide, wake or sleep, dance, wave, open Settings, check for updates, quit. |
| **Three sizes** | Small, medium or large. |
| **Open at login** | Optional. Start Pockito when you sign in. |
 
<br>
 
## The notch panel
 
A glass panel at the top of your screen. Hover over it to expand, click to pin it open, and move away to collapse it. Press **Alt + Space** from anywhere to jump straight to search.
 
| Tab | What you get |
| :--- | :--- |
| **Music** | Now-playing card with album art, play/pause, next/previous and seeking for whatever is playing in Windows. |
| **Search** | Launch apps, open Windows settings pages and search from one box. |
| **Calendar and reminders** | A calendar plus quick reminders written in plain text, like `call mum 6pm`. |
| **Notes** | Multiple notes with a side list and a simple editor. |
| **File shelf** | Drop files here to park them, then drag them back out wherever you need. |
| **Widgets** | Local weather (Open-Meteo, no API key) and your drives with free space. |
| **Tools** | Screenshot (snip an area or grab the full screen, saved to `Pictures\Pockito`) and a file converter. |
| **Task manager** | Live CPU, memory, disk and network stats, plus the running apps with an End task button. |
| **Screen time** | How long you spent in each app today, active and in the background. |
| **Clipboard** | History of what you copied, text, images and files. |
| **Notifications** | Pockito's own feed for timers, reminders, captures and system events. |
| **Quick controls** | Volume, brightness, Wi-Fi, Bluetooth, battery and more. See below. |
| **Settings** | Everything about your pet, AI and the notch itself. |
 
**File converter.** Images (PNG, JPG, BMP, GIF, TIFF), DOCX to TXT, and MD or TXT to HTML.
 
**Accent colour.** Pick any colour for the notch buttons. Text on top of it automatically stays readable.
 
<br>
 
## Quick controls: Wi-Fi, Bluetooth and more
 
The Quick controls tab is a grid of tiles plus two expandable lists.
 
| Tile | What it does |
| :--- | :--- |
| **Wi-Fi** | On or off, shows the connected network. |
| **Bluetooth** | On or off, shows the connected device. |
| **Airplane mode** | Opens Windows Settings (Windows has no reliable switch without admin rights). |
| **Energy saver** | Turns Battery Saver on or off. |
| **Do not disturb** | Pauses notifications. |
| **Live captions** | Opens Windows Live captions (`Win + Ctrl + L`). |
| **Accessibility** | Opens Windows Accessibility settings. |
| **Battery** | Percentage, charging state and estimated runtime. |
 
Plus a **volume slider with mute** and a **brightness slider** (on screens that expose brightness control).
 
### Wi-Fi networks
 
Open the list and Pockito scans automatically, then refreshes in the background while the list stays open. Tap a network to connect. Secured networks ask for the password once and save a profile. Saved networks connect with one tap.
 
### Bluetooth devices
 
Open the list and Pockito finds devices by itself, with no Scan button needed.
 
- **My devices.** Your paired speakers, earbuds, headphones, keyboards and more, with their connected state.
- **Nearby devices.** Everything discoverable around you, Bluetooth Classic and Bluetooth LE. Tap one to **pair and connect** in one go.
- **Device type.** Each device shows what it is: Speaker, Headphones, Headset, Keyboard, Mouse, Phone, Wearable and so on.
- **Unnamed devices.** Devices that do not broadcast a name are tucked behind a "Show other nearby devices" button so the list stays clean.
- **Live refresh.** The list updates every 20 seconds while it is open.
 
> [!TIP]
> To make new earbuds, pods or a speaker show up, put them in pairing mode first (usually hold the button on the case or device). A device that is already connected to your phone often stops being visible, so disconnect it there first.
 
Bluetooth runs in its own background helper, so a slow or stuck Bluetooth call can never freeze music, volume or Wi-Fi.
 
<br>
 
## Chat with your pet
 
One bubble floats above your pet and stays put. Type, snap a screenshot, or attach a file. Your pet stays still while it listens. There is also a full chat window you can open from the notch.
 
<div align="center">
  <img src="pockito-readme/wolf-chat.svg" alt="Chatting with the wolf: 'hi wolfy' and the wolf answers 'Woof woof!'" width="100%">
</div>
 
<br>
 
| Button | What it does |
| :---: | :--- |
| 📷 | Drag to select any part of your screen, then ask about it. |
| 📎 | Upload a file and ask about it. |
| ⬆️ | Send your message. |
 
Replies support Markdown with syntax-highlighted code blocks.
 
<br>
 
## Give Pockito a brain
 
AI is optional and runs on **free Groq models** with your own key. Nothing is sent until you turn it on and ask.
 
<div align="center">
  <img src="pockito-readme/ai-setup.svg" alt="The Pockito AI window: sign in at Groq, create a key, paste it below" width="100%">
</div>
 
<br>
 
1. **Sign in at Groq.** Open [console.groq.com/keys](https://console.groq.com/keys).
2. **Create a key.** Make a new API key and copy it.
3. **Paste it in Pockito.** Paste the key and press **Save & Continue**.
 
Pockito checks which models your key can use and picks the best one for text and a separate one for images, so it keeps working when Groq changes its model list.
 
> [!NOTE]
> Your chats and screen selections are sent to Groq. Your key is encrypted on your computer. You can switch AI on or off from the tray menu, and the saved key stays saved when AI is off. To change it, open the window again and paste a new one.
 
<br>
 
## Settings
 
Open **Settings** from the tray or the notch.
 
| Setting | Options |
| :--- | :--- |
| Character | Blue Fish, Wolf, Guinea Pig, Bunny, Duckling, Wraith |
| Name | Your own name for each pet |
| Hide pet | Hide the character (the tray icon brings it back) |
| Size | Small, medium, large |
| Auto walk and speed | On or off, adjustable speed |
| Fall asleep after | Never, 2, 5 or 15 minutes |
| Open at login | On or off |
| Enable AI chat | On or off |
| Enable notch panel | On or off |
| Button accent colour | Any colour, with a reset to the default blue |
 
Settings are stored in a `settings.json` file in your user data folder.
 
<br>
 
## Get started
 
You need [Node.js](https://nodejs.org) 22 or newer installed.
 
```bash
git clone https://github.com/AkkhileshCod3s/Pockito.git
cd Pockito
npm install
npm start
```
 
`npm start` builds the app and launches it. For development with live reload use `npm run dev`.
 
<br>
 
## Scripts
 
| Command | What it does |
| :--- | :--- |
| `npm start` | Build, then launch Electron. |
| `npm run dev` | Start the Vite dev server and launch Electron pointed at it. |
| `npm run build` | Build the front end into `dist/` with Vite. |
| `npm run dist` | Build and package an installer with electron-builder. |
| `npm run icons` | Regenerate app icons from the source artwork. |
| `node --test tests/*.test.js` | Run the test suite. |
 
<br>
 
## Build and release
 
- **Windows:** NSIS installer (`Pockito-Setup-<version>.exe`) with a choice of install folder plus desktop and Start Menu shortcuts.
- **macOS:** `.dmg` and `.zip`.
- **Linux:** Utility category with a synced desktop name.
- **Releases:** pushing a tag like `v0.5.1` runs the GitHub Actions workflow in `.github/workflows/release.yml`, which builds on Windows and macOS and uploads the files to a GitHub release. Code signing and notarisation secrets for macOS are documented inside the workflow file.
- **Auto update:** the app checks for updates shortly after launch and then every 4 hours, and you can check manually from the tray menu.
 
<br>
 
## Project structure
 
```text
Pockito/
├── index.html                 Pet window entry
├── notch.html                 Notch panel entry
├── notch-chat.html            Notch chat window entry
├── vite.config.js             Three entry points: pet, notch, notch chat
├── package.json               Dependencies, scripts, electron-builder config
│
├── electron/                  Desktop shell (main process)
│   ├── main.js                App lifecycle, pet window, tray, screen capture
│   ├── settings.js            Defaults, validation, settings.json
│   ├── updater.js             Auto update
│   ├── ai.js                  Groq client, key storage, model selection
│   ├── ai/prompts.js          System prompts
│   ├── notch.js               Notch window, services, IPC, Alt+Space hotkey
│   ├── notch-chat-window.js   Chat window opened from the notch
│   ├── *-preload.cjs          Secure bridges between main and renderer
│   ├── ui/                    Small windows: AI setup, pet name, capture overlay
│   └── notch/                 Notch back end
│       ├── ps-script.js       Main PowerShell system bridge (media, volume, battery, Wi-Fi)
│       ├── ps-bridge.js       Runs a PowerShell process and talks JSON to it
│       ├── ps-once.js         One-shot PowerShell commands
│       ├── bt-script.js       Dedicated Bluetooth worker script
│       ├── bluetooth.js       Bluetooth discovery, pairing, connect, disconnect
│       ├── network.js         Wi-Fi status, scan, connect
│       ├── toggles.js         Wi-Fi, Bluetooth and Do not disturb switches
│       ├── battery.js, volume.js, media.js
│       ├── clipboard.js, notes.js, reminders.js, feed.js, store.js
│       ├── screentime.js, sysmon.js, search.js, tools.js, weather.js
│       └── snip-overlay.html, snip-preload.cjs
│
├── src/                       Front end (renderer)
│   ├── main.js                Pet window start-up
│   ├── core/                  Render loop, stage, screen space, settings
│   ├── character/             Behaviour: states, locomotion, personality, emotes
│   ├── animation/             State machine and poses
│   ├── interaction/           Pointer tracking and the right-click menu
│   ├── mobs/                  Pet registry
│   ├── bluefish/ wolf/ guineapig/ bunny/ duckling/ wraith/
│   │                          One folder per pet: model, rig and face
│   ├── face/                  Shared face display and expressions
│   ├── ai/                    Chat bubble and chat panel
│   ├── ui/                    Markdown rendering and chat messages
│   ├── notch/                 Notch panel UI
│   │   ├── main.js, style.css, icons.js, colors.js, util.js, accentPicker.js
│   │   └── tabs/              music, search, calendar, notes, shelf, widgets, tools,
│   │                          taskmgr, screentime, clipboard, notifications,
│   │                          quick, settings
│   └── notch-chat/            Notch chat window UI
│
├── assets/                    3D models (.glb) and tray icons
├── build/                     App icons for packaging
├── scripts/                   launch.mjs, make-icons.mjs
├── tests/                     Node test runner suites
├── pockito-readme/            README artwork
├── dist/                      Build output (generated)
└── .github/workflows/         Release pipeline
```
 
<br>
 
## How it works
 
- **Two layers.** Electron's main process (`electron/`) owns windows, the tray, files, screen capture and the system. The renderer (`src/`) draws the pet with Three.js and builds the notch UI. They talk through preload scripts with a small, explicit set of IPC calls.
- **Pets are rigs.** Every pet exposes the same interface (root, joints, face, height, pose and animate), so the behaviour code in `character/` works for all of them. Adding a pet means adding a model, a rig and an entry in `mobs/index.js`.
- **System bridge.** Windows features (media session, volume, battery, Wi-Fi, brightness, clipboard files) go through one long-running PowerShell process that speaks JSON lines. Requests run one at a time with timeouts, and the bridge restarts itself if it dies.
- **Bluetooth worker.** Bluetooth uses its own PowerShell process with a timeout on every Windows call. It starts when needed, restarts if it hangs and shuts down after a minute of silence.
- **Quick controls worker.** The Wi-Fi and Bluetooth radio switches also use a dedicated worker, so toggling them never waits behind a scan.
- **Polling only when needed.** Task manager, screen time and quick controls only poll while their tab is visible.
 
<br>
 
## Platform support
 
| Platform | Pet and AI chat | Notch panel |
| :--- | :---: | :---: |
| Windows 10 / 11 | Yes | Full |
| macOS | Yes | Partial (the Windows-only controls such as Wi-Fi, Bluetooth, media and quick toggles are not available) |
| Linux | Yes (builds only) | Partial |
 
The notch's system controls are built on Windows APIs, so Windows is the best-supported platform.
 
<br>
 
## Privacy
 
- Everything runs on your computer. The pet, notch, notes, clipboard history and screen time stay local.
- **AI is off by default.** When on, only what you type, attach or select is sent to Groq, and only when you send it.
- Your Groq key is stored encrypted on your computer.
- **Weather** uses Open-Meteo and approximates your location from your public IP address through ip-api.com. Results are cached for 30 minutes.
- Screenshots are saved to `Pictures\Pockito`.
- Pockito checks GitHub releases for updates.
 
<br>
 
## Testing
 
```bash
node --test tests/*.test.js
```
 
The suites cover accent colour contrast, panel polling, pet face and cleanup behaviour, the quick toggles and the Bluetooth worker (it never retries a timed-out call and restarts after one).
 
<br>
 
## Troubleshooting
 
| Problem | Try this |
| :--- | :--- |
| The notch does not appear | Open Settings and check **Enable notch panel** is on. |
| Alt + Space does nothing | Another app may already own that shortcut. |
| Bluetooth list is empty | Make sure Bluetooth is on, then put the device in pairing mode and wait about 10 seconds. |
| Nearby Wi-Fi networks do not show | Turn on Location Services in Windows Settings. Windows requires it to scan. |
| Brightness slider is missing | Some external monitors do not expose brightness control to Windows. |
| AI does not answer | Re-open the AI window and paste your Groq key again. |
| Pet disappeared | Click the tray icon and choose **Show Pockito**. |
 
<br>
 
## Credits
 
- **Minecraft Wolf (Baby)** by [Matt Alexander](https://sketchfab.com/3d-models/minecraft-wolf-f9181c2d3ea546988187be74173b406b), licensed [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/).
- Built with [Electron](https://www.electronjs.org), [Vite](https://vitejs.dev), [Three.js](https://threejs.org), [marked](https://marked.js.org), [DOMPurify](https://github.com/cure53/DOMPurify), [highlight.js](https://highlightjs.org), [systeminformation](https://systeminformation.io) and [electron-updater](https://www.electron.build).
- AI by [Groq](https://groq.com).
- Weather by [Open-Meteo](https://open-meteo.com).
 
## License
 
Released under the [MIT License](LICENSE).
 
<div align="center">
 
<br>
 
<img src="pockito-readme/divider.svg" alt="" width="70%">
 
Made by [@AkkhileshCod3s](https://github.com/AkkhileshCod3s) and [@AnshCodes94](https://github.com/AnshCodes94)
 
</div>
 