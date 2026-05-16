cask "granary" do
  version "0.1.0"
  sha256 :no_check

  url "https://github.com/mallochio/granary/releases/download/v#{version}/Granary.dmg"
  name "Granary"
  desc "macOS meeting assistant with video capture & social signal analysis"
  homepage "https://github.com/mallochio/granary"

  livecheck do
    url :url
    strategy :github_latest
  end

  auto_updates true
  depends_on macos: ">= :sequoia"

  app "Granary.app"

  zap trash: [
    "~/Library/Application Support/Granary",
    "~/Library/Caches/com.mallochio.granary",
    "~/Library/HTTPStorages/com.mallochio.granary",
    "~/Library/Preferences/com.mallochio.granary.plist",
    "~/Library/Saved Application State/com.mallochio.granary.savedState",
  ]
end
