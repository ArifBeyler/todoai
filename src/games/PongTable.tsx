import { useEffect, useRef, useState } from "react";
import { PanResponder, View, Text, StyleSheet } from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  Rect,
  Path,
  Ellipse,
  Circle,
  G,
  Line,
} from "react-native-svg";
import { uiText } from "@/src/i18n/uiCopy";
import { frame } from "@/src/ui/frame";

const cups = [
  [100, 61],
  [140, 61],
  [180, 61],
  [220, 61],
  [120, 85],
  [160, 85],
  [200, 85],
  [140, 109],
  [180, 109],
  [160, 133],
];
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
type Flight = { x: number; y: number; t: number };
function position(f: Flight | null) {
  if (!f) return { x: 160, y: 346, z: 8, r: 10 };
  const { x, y, t } = f;
  // Project the ball onto the table. Its second arc crosses the lip on descent.
  const groundEnd = 225 - y * 1.8 + 26;
  const ground = 346 + (groundEnd - 346) * t;
  const bounce = 0.56;
  const u = t <= bounce ? t / bounce : (t - bounce) / (1 - bounce);
  const z =
    t <= bounce
      ? 8 * (1 - u) + 64 * 4 * u * (1 - u)
      : 26 * u + 49 * 4 * u * (1 - u);
  return { x: 160 + (x * 3.2 - 160) * t, y: ground, z, r: 10 - 4 * t };
}
export function PongTable({
  mine,
  active,
  busy,
  cleared,
  replay,
  submit,
}: {
  mine: boolean;
  active: boolean;
  busy: boolean;
  cleared: number;
  replay: [number, number, number] | null;
  submit: (x: number, y: number) => void;
}) {
  const width = useRef(320),
    raf = useRef(0),
    moving = useRef(false),
    started = useRef(0);
  const [flight, setFlight] = useState<Flight | null>(null),
    [drag, setDrag] = useState(0);
  const props = useRef({ mine, active, busy, submit });
  props.current = { mine, active, busy, submit };
  useEffect(() => {
    if (!active) {
      cancelAnimationFrame(raf.current);
      moving.current = false;
      setFlight(null);
      setDrag(0);
    }
    return () => cancelAnimationFrame(raf.current);
  }, [active]);
  const [watching, setWatching] = useState(false);
  const initialReplay = useRef(replay);
  useEffect(() => {
    const last = initialReplay.current;
    if (!active || !last) return;
    initialReplay.current = null;
    setWatching(true);
    moving.current = true;
    const start = Date.now();
    function tick() {
      const t = clamp((Date.now() - start) / 860, 0, 1);
      setFlight({ x: last![0], y: last![1], t });
      if (t < 1) raf.current = requestAnimationFrame(tick);
      else {
        setFlight(null);
        setWatching(false);
        moving.current = false;
      }
    }
    tick();
    return () => {
      cancelAnimationFrame(raf.current);
      setWatching(false);
      moving.current = false;
    };
  }, [active]);
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (e) =>
        props.current.mine &&
        props.current.active &&
        !props.current.busy &&
        !moving.current &&
        e.nativeEvent.locationY > width.current * 0.78,
      onPanResponderGrant: () => {
        started.current = Date.now();
        setDrag(1);
      },
      onPanResponderMove: (_, g) =>
        setDrag(clamp(-g.dy / width.current, 0, 0.85)),
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => setDrag(0),
      onPanResponderRelease: (_, g) => {
        setDrag(0);
        if (
          !props.current.active ||
          moving.current ||
          g.dy > -width.current * 0.06
        )
          return;
        const distance = -g.dy / width.current,
          speed =
            distance / Math.max(0.1, (Date.now() - started.current) / 1000);
        const x = Math.round(clamp(50 + (g.dx / width.current) * 125, 0, 100));
        const y = Math.round(
          clamp(distance * 108 + Math.min(16, speed * 5), 0, 100),
        );
        moving.current = true;
        const start = Date.now();
        const animate = () => {
          const t = clamp((Date.now() - start) / 860, 0, 1);
          setFlight({ x, y, t });
          if (t < 1) {
            raf.current = requestAnimationFrame(animate);
          } else {
            moving.current = false;
            props.current.submit(x, y);
            setFlight(null);
          }
        };
        animate();
      },
    }),
  ).current;
  const ball = position(flight);
  return (
    <View>
      <View
        testID="pong-table"
        accessibilityLabel={uiText("Atış alanı")}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        style={s.board}
        {...responder.panHandlers}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 320 400">
            <Defs>
              <LinearGradient id="wood" x2="100%" y2="100%">
                <Stop stopColor="#F0D4A4" />
                <Stop offset=".55" stopColor="#CC9D69" />
                <Stop offset="1" stopColor="#EDD0A1" />
              </LinearGradient>
              <LinearGradient id="felt" x2="0%" y2="100%">
                <Stop stopColor="#227A60" />
                <Stop offset="1" stopColor="#175A48" />
              </LinearGradient>
              <LinearGradient id="red">
                <Stop stopColor="#8E1F25" />
                <Stop offset=".28" stopColor="#FA5746" />
                <Stop offset=".68" stopColor="#E43030" />
                <Stop offset="1" stopColor="#9B1C27" />
              </LinearGradient>
              <RadialGradient id="ball" cx="35%" cy="25%" r="80%">
                <Stop stopColor="#FFFFFF" />
                <Stop offset=".5" stopColor="#FFF6DF" />
                <Stop offset="1" stopColor="#C7AB82" />
              </RadialGradient>
            </Defs>
            <Rect width="320" height="400" fill="url(#wood)" />
            {Array.from({ length: 9 }, (_, i) => (
              <Path
                key={i}
                d={`M ${i * 43 - 30} 0 q -9 70 5 148 t -12 255`}
                stroke="#9F7447"
                opacity=".16"
                fill="none"
              />
            ))}
            <Path
              d="M 40 40 L280 40 L354 395 L-34 395 Z"
              fill="#663F2D"
              opacity=".45"
            />
            <Path
              d="M 38 34 L282 34 L354 384 L-34 384 Z"
              fill="url(#felt)"
              stroke="#F4EDD8"
              strokeWidth="5"
            />
            <Line
              x1="160"
              y1="35"
              x2="160"
              y2="383"
              stroke="#E7EFDD"
              strokeWidth="2"
              opacity=".76"
            />
            {cups.map(([x, y], i) =>
              (watching && replay ? replay[2] : cleared) & (1 << i) ? null : (
                <G key={i}>
                  <Ellipse
                    cx={x + 4}
                    cy={y + 28}
                    rx="17"
                    ry="6"
                    fill="#123B2F"
                    opacity=".36"
                  />
                  <Path
                    d={`M ${x - 19} ${y} l 5 27 q 14 10 28 0 l 5 -27 Z`}
                    fill="url(#red)"
                  />
                  <Ellipse cx={x} cy={y} rx="19" ry="10.5" fill="#F7E9D9" />
                  <Ellipse cx={x} cy={y} rx="16" ry="7.5" fill="#853330" />
                  <Path
                    d={`M ${x - 14} ${y + 2} q 14 -9 28 0`}
                    stroke="#B94D42"
                    strokeWidth="2"
                    fill="none"
                  />
                </G>
              ),
            )}
            {(mine || flight) && (
              <>
                <Ellipse
                  cx={ball.x + 2}
                  cy={ball.y}
                  rx={ball.r + 1}
                  ry="3.4"
                  opacity={Math.max(0.13, 0.4 - ball.z / 200)}
                  fill="#102B22"
                />
                <Circle
                  cx={ball.x}
                  cy={ball.y - ball.z}
                  r={ball.r}
                  fill="url(#ball)"
                />
              </>
            )}
            {mine && !flight && (
              <Path
                d="M151 366 l9 -8 9 8"
                fill="none"
                stroke="#E8F3D6"
                opacity={drag ? 0.95 : 0.65}
                strokeWidth="2.5"
              />
            )}
          </Svg>
        </View>
      </View>
      <Text style={s.caption}>
        {uiText(
          mine
            ? "Topu ileri kaydırıp bırak. Masadan sektirerek bardağa sok."
            : "Rakibin atış yapıyor.",
        )}
      </Text>
    </View>
  );
}
const s = StyleSheet.create({
  board: {
    width: "100%",
    aspectRatio: 320 / 400,
    overflow: "hidden",
    borderRadius: 20,
  },
  caption: {
    color: frame.inkSoft,
    fontSize: 15,
    lineHeight: 20,
    marginTop: 12,
  },
});
