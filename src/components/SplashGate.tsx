import { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { catalogService } from "../services/catalogService";
import { libraryStore } from "../state/libraryStore";
import { colors } from "../theme/tokens";

interface SplashGateProps {
  onComplete: () => void;
}

const ANIMATION_DURATION_MS = 1350;
const BOOT_TIMEOUT_MS = 1800;

export function SplashGate({ onComplete }: SplashGateProps) {
  const markX = useRef(new Animated.Value(0)).current;
  const wordmarkOpacity = useRef(new Animated.Value(0)).current;
  const completed = useRef(false);

  useEffect(() => {
    let active = true;
    const finish = () => {
      if (!active || completed.current) return;
      completed.current = true;
      onComplete();
    };

    const animation = Animated.parallel([
      Animated.timing(markX, {
        toValue: -52,
        duration: ANIMATION_DURATION_MS,
        useNativeDriver: true,
      }),
      Animated.timing(wordmarkOpacity, {
        toValue: 1,
        duration: ANIMATION_DURATION_MS,
        useNativeDriver: true,
      }),
    ]);

    const bootReady = Promise.allSettled([
      libraryStore.hydrate(),
      catalogService.prefetchHomeFeed({ timeoutMs: 1200 }),
    ]);
    let hardTimeoutId: ReturnType<typeof setTimeout>;
    const hardTimeout = new Promise<void>((resolve) => {
      hardTimeoutId = setTimeout(resolve, BOOT_TIMEOUT_MS);
    });

    animation.start(({ finished }) => {
      if (!finished || !active) return;
      void Promise.race([bootReady.then(() => undefined), hardTimeout])
        .then(finish)
        .finally(() => clearTimeout(hardTimeoutId));
    });

    return () => {
      active = false;
      animation.stop();
      clearTimeout(hardTimeoutId);
    };
  }, [markX, onComplete, wordmarkOpacity]);

  return (
    <View accessibilityLabel="Yaga is starting" accessibilityRole="progressbar" style={styles.overlay}>
      <View style={styles.markStage}>
        <Animated.View style={[styles.mark, { transform: [{ translateX: markX }] }]}>
          <Text style={styles.markText}>Y</Text>
        </Animated.View>
        <Animated.Text style={[styles.wordmark, { opacity: wordmarkOpacity }]}>
          Yaga
        </Animated.Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    backgroundColor: colors.bg,
    justifyContent: "center",
    zIndex: 100,
  },
  markStage: {
    alignItems: "center",
    height: 72,
    justifyContent: "center",
    width: "100%",
  },
  mark: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: 18,
    height: 64,
    justifyContent: "center",
    left: "50%",
    marginLeft: -32,
    position: "absolute",
    width: 64,
  },
  markText: {
    color: colors.text,
    fontSize: 36,
    fontWeight: "800",
    lineHeight: 42,
  },
  wordmark: {
    color: colors.text,
    fontSize: 36,
    fontWeight: "700",
    left: "50%",
    marginLeft: 0,
    position: "absolute",
  },
});
