import { PlopProvider } from "@plop-ui/react";
import { useApp } from "./store";
import { Home } from "./ui/screens/Home";
import { Setup } from "./ui/screens/Setup";
import { Play } from "./ui/screens/Play";

export default function App() {
  const screen = useApp((s) => s.screen);
  const sound = useApp((s) => s.prefs.sound);
  return (
    <PlopProvider surface="poster" sound={sound} className="min-h-dvh">
      {screen === "home" && <Home />}
      {screen === "setup" && <Setup />}
      {screen === "play" && <Play />}
    </PlopProvider>
  );
}
