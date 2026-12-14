// Video demos for the CSF project page.
// Edit this file to add or remove scenes; the page code does not change.
// Loaded as a plain <script> so the page also works from file://.
//
// Comparisons use <scene.dir>/<method id>.mp4 and poster.jpg.
// Gallery clips use <backbone.dir>/<slot>.mp4 and <slot>.jpg and loop independently.

window.CSF_DATA = {
  backbones: [
    {
      id: "wan22",
      label: "Wan2.2-5B",
      methods: [
        { id: "csf", label: "CSF (ours)", ours: true },
        { id: "sf", label: "Self Forcing (SolarWM-5B)", short: "SF" },
        { id: "fullcmd", label: "Full CMD", short: "Full CMD" },
        { id: "causvid", label: "CausVid", short: "CausVid" }
      ],
      scenes: [
        { id: "rural-valley", title: "Rural valley", duration: 60, source: "ABot",
          dir: "static/videos/cmp/rural-valley/" },
        { id: "stone-courtyard", title: "Stone courtyard", duration: 20, source: "MiraData",
          dir: "static/videos/cmp/stone-courtyard/" },
        { id: "colonial-plaza", title: "Colonial plaza", duration: 10, source: "OmniWorld",
          dir: "static/videos/cmp/colonial-plaza/" },
        { id: "open-plan-home", title: "Modern apartment", duration: 10, source: "RealCam-Vid",
          dir: "static/videos/cmp/open-plan-home/" }
      ]
    },
    {
      id: "h3",
      label: "MiniMax H3",
      preview: true,
      layout: "gallery",
      pageSize: 4,
      dir: "static/videos/h3/",
      scenes: [
        { id: "021", title: "Driving through a sunlit town" },
        { id: "144", title: "Modern kitchen" },
        { id: "447", title: "Aerial view of a suburban neighborhood" },
        { id: "397", title: "Cobblestone street" },
        { id: "146", title: "Futuristic city" },
        { id: "384", title: "Driving at night" },
        { id: "651", title: "Underground cavern" },
        { id: "571", title: "Industrial waterfront" }
      ]
    }
  ]
};
