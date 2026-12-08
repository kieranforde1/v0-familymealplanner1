const appUrl = document.getElementById("appUrl")
const token = document.getElementById("token")
const status = document.getElementById("status")

chrome.storage.local.get(["appUrl", "token"]).then((s) => {
  appUrl.value = s.appUrl ?? ""
  token.value = s.token ?? ""
})

document.getElementById("save").addEventListener("click", async () => {
  let origin
  try {
    origin = new URL(appUrl.value.trim()).origin
  } catch {
    status.textContent = "That address isn't valid."
    return
  }
  // Ask Chrome for access to the meal planner's address only
  const granted = await chrome.permissions.request({ origins: [`${origin}/*`] })
  if (!granted) {
    status.textContent = "Access to the meal planner was refused."
    return
  }
  await chrome.storage.local.set({ appUrl: origin, token: token.value.trim() })
  status.textContent = "Saved."
})
