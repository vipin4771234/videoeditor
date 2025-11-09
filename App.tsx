import { StatusBar } from "expo-status-bar";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  PanResponder,
  Dimensions,
  TextInput,
  Modal,
  ToastAndroid,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import Video, { VideoRef } from "react-native-video";
import { addChangeListener, transformVideo } from "./modules/my-module";
import ColorPicker, {
  Preview,
  HueSlider,
  OpacitySlider,
  Swatches,
} from "reanimated-color-picker";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const SLIDER_WIDTH = SCREEN_WIDTH - 40;
const HANDLE_SIZE = 30;

interface OverlayText {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
}

export default function App() {
  const [videoUri, setVideoUri] = useState("");
  const [genVideoUri, setGenVideoUri] = useState("");
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [editing, setEditing] = useState(false);

  const [overlay, setOverlay] = useState<OverlayText | null>(null);
  const [fontSizeInput, setFontSizeInput] = useState("24");
  const [colorPickerVisible, setColorPickerVisible] = useState(false);

  const videoRef = useRef<VideoRef>(null);
  const durationRef = useRef(0);
  const trimStartRef = useRef(0);
  const trimEndRef = useRef(0);
  const containerLayout = useRef({ width: SCREEN_WIDTH, height: 250 });

  const dragX = useRef(0);
  const dragY = useRef(0);
  const overlayRef = useRef<OverlayText | null>(overlay);
  const startX = useRef(0);
  const endX = useRef(0);

  const [startResponder, setStartResponder] = useState<any>(null);
  const [endResponder, setEndResponder] = useState<any>(null);

  useEffect(() => { durationRef.current = duration; }, [duration]);
  useEffect(() => { trimStartRef.current = trimStart; }, [trimStart]);
  useEffect(() => { trimEndRef.current = trimEnd; }, [trimEnd]);
  useEffect(() => { overlayRef.current = overlay; }, [overlay]);

  useEffect(() => {
    const subscription = addChangeListener((data) => {
      if (data?.value) {
        ToastAndroid.show("Video Generated", ToastAndroid.LONG);
        setGenVideoUri(data.value)
      };
    });
    return () => subscription.remove();
  }, []);

  const pickVideo = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"] });
      if (!result.canceled) setVideoUri(result.assets[0].uri);
    } catch (error) {
      console.error(error);
    }
  };

  const handleTrim = async () => {
    if (trimEnd - trimStart < 3) {
      alert("Minimum trim length is 3 seconds.");
      return;
    }
    if (!overlay) return;
    await transformVideo(
      videoUri,
      trimStart,
      trimEnd,
      overlay.text,
      parseInt(overlay.color.replace("#", ""), 16),
      overlay.fontSize,
      overlay.x,
      overlay.y
    );
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? "0" + secs : secs}`;
  };

  const valueToPosition = (value: number) =>
    durationRef.current > 0 ? (value / durationRef.current) * SLIDER_WIDTH : 0;
  const positionToValue = (pos: number) =>
    durationRef.current > 0 ? (pos / SLIDER_WIDTH) * durationRef.current : 0;

  useEffect(() => {
    if (duration <= 0) return;

    const start = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { startX.current = valueToPosition(trimStartRef.current); },
      onPanResponderMove: (_, gestureState) => {
        let newX = startX.current + gestureState.dx;
        const maxX = valueToPosition(trimEndRef.current) - HANDLE_SIZE;
        newX = Math.max(0, Math.min(newX, maxX));
        setTrimStart(positionToValue(newX));
      },
      onPanResponderRelease: () => { startX.current = valueToPosition(trimStartRef.current); },
    });

    const end = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { endX.current = valueToPosition(trimEndRef.current); },
      onPanResponderMove: (_, gestureState) => {
        let newX = endX.current + gestureState.dx;
        const minX = valueToPosition(trimStartRef.current) + HANDLE_SIZE;
        newX = Math.min(SLIDER_WIDTH, Math.max(newX, minX));
        setTrimEnd(positionToValue(newX));
      },
      onPanResponderRelease: () => { endX.current = valueToPosition(trimEndRef.current); },
    });

    setStartResponder(start);
    setEndResponder(end);
  }, [duration]);

  const dragResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        if (!overlayRef.current) return;
        dragX.current = overlayRef.current.x;
        dragY.current = overlayRef.current.y;
      },
      onPanResponderMove: (_, gesture) => {
        if (!overlayRef.current) return;
        const newX = dragX.current + gesture.dx / containerLayout.current.width;
        const newY = dragY.current + gesture.dy / containerLayout.current.height;
        setOverlay(prev => prev ? {
          ...prev,
          x: Math.min(Math.max(newX, 0), 1),
          y: Math.min(Math.max(newY, 0), 1)
        } : null);
      },
      onPanResponderTerminationRequest: () => false,
    })
  ).current;

  const addOverlayText = () => {
    setOverlay({
      text: "Hello World",
      x: 0.2,
      y: 0.2,
      fontSize: parseInt(fontSizeInput),
      color: overlay?.color || "#ffffff",
    });
  };

  const handleFontSizeChange = (size: string) => {
    setFontSizeInput(size);
    if (!overlay) return;
    const parsed = parseInt(size) || overlay.fontSize;
    setOverlay(prev => prev ? { ...prev, fontSize: parsed } : null);
  };

  return (
    <View style={styles.container}>
      <StatusBar style="auto" />
      <TouchableOpacity onPress={pickVideo} style={styles.button}>
        <Text style={styles.buttonText}>Pick Video</Text>
      </TouchableOpacity>

      {videoUri !== "" && (
        <>
          <View style={{ width: containerLayout.current.width, height: containerLayout.current.height }}>
            <Video
              ref={videoRef}
              source={{ uri: videoUri }}
              style={styles.video}
              resizeMode="contain"
              paused={!isPlaying}
              onLoad={(meta) => {
                setDuration(meta.duration);
                setTrimStart(0);
                setTrimEnd(meta.duration);
              }}
              onProgress={(progress) => setCurrentTime(progress.currentTime)}
              onEnd={() => setIsPlaying(false)}
            />

            {overlay && (
              <View
                style={{
                  position: "absolute",
                  left: overlay.x * containerLayout.current.width,
                  top: overlay.y * containerLayout.current.height,
                  borderWidth: 1,
                  borderColor: "white",
                  padding: 5,
                }}
              >
                {editing ? (
                  <TextInput
                    value={overlay.text}
                    onChangeText={text => setOverlay(prev => prev ? { ...prev, text } : null)}
                    onBlur={() => setEditing(false)}
                    autoFocus
                    style={{ fontSize: overlay.fontSize, color: overlay.color, minWidth: 50 }}
                  />
                ) : (
                  <TouchableOpacity onPress={() => setEditing(true)}>
                    <Text style={{ fontSize: overlay.fontSize, color: overlay.color }}>
                      {overlay.text}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Resize buttons */}
                <View style={{ position: "absolute", top: -10, right: -10, flexDirection: "row" }}>
                  <TouchableOpacity onPress={() => handleFontSizeChange((overlay.fontSize + 2).toString())} style={styles.resizeButton}>
                    <Text style={{ color: "white", fontWeight: "bold" }}>+</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleFontSizeChange((overlay.fontSize - 2).toString())} style={[styles.resizeButton, { marginLeft: 5 }]}>
                    <Text style={{ color: "white", fontWeight: "bold" }}>-</Text>
                  </TouchableOpacity>
                </View>

                {/* Drag circle handle */}
                <View
                  {...dragResponder.panHandlers}
                  style={{
                    position: "absolute",
                    bottom: -10,
                    left: -10,
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    backgroundColor: "blue",
                    zIndex: 100,
                  }}
                />
              </View>
            )}
          </View>

          {/* Video controls */}
          <View style={styles.controls}>
            <TouchableOpacity onPress={() => setIsPlaying(prev => !prev)} style={styles.playButton}>
              <Text style={styles.playButtonText}>{isPlaying ? "Pause" : "Play"}</Text>
            </TouchableOpacity>

            <View style={styles.sliderTrack}>
              <View style={{
                position: "absolute",
                left: valueToPosition(trimStart),
                width: valueToPosition(trimEnd) - valueToPosition(trimStart),
                height: 8,
                backgroundColor: "#4caf50",
                borderRadius: 4,
              }} />
              <View style={{
                position: "absolute",
                left: 0,
                width: (currentTime / duration) * SLIDER_WIDTH,
                height: 4,
                backgroundColor: "#f44336",
                top: 2,
                borderRadius: 2,
              }} />
              <Text style={{ position: "absolute", top: 12, left: valueToPosition(trimStart) - 15, color: "white", fontSize: 12 }}>{formatTime(trimStart)}</Text>
              <Text style={{ position: "absolute", top: 12, left: valueToPosition(trimEnd) - 15, color: "white", fontSize: 12 }}>{formatTime(trimEnd)}</Text>

              {startResponder && <View {...startResponder.panHandlers} style={{
                position: "absolute",
                left: valueToPosition(trimStart) - HANDLE_SIZE / 2,
                width: HANDLE_SIZE,
                height: HANDLE_SIZE,
                borderRadius: HANDLE_SIZE / 2,
                backgroundColor: "#2196f3",
                top: -10,
                zIndex: 10,
              }} />}
              {endResponder && <View {...endResponder.panHandlers} style={{
                position: "absolute",
                left: valueToPosition(trimEnd) - HANDLE_SIZE / 2,
                width: HANDLE_SIZE,
                height: HANDLE_SIZE,
                borderRadius: HANDLE_SIZE / 2,
                backgroundColor: "#2196f3",
                top: -10,
                zIndex: 10,
              }} />}
            </View>
          </View>

          <Text style={{ marginTop: 10, color: "#fff" }}>
            Trim: {formatTime(trimStart)} → {formatTime(trimEnd)}
          </Text>

          <TouchableOpacity onPress={handleTrim} style={[styles.button, { backgroundColor: "#4caf50" }]}>
            <Text style={styles.buttonText}>Trim Video</Text>
          </TouchableOpacity>

          {/* Overlay Text Section */}
          <View style={{ marginTop: 20, width: "100%", alignItems: "center" }}>
            <TextInput
              placeholder="Enter overlay text"
              value={overlay?.text || ""}
              onChangeText={text => setOverlay(prev => prev ? { ...prev, text } : { text, x: 0.2, y: 0.2, fontSize: parseInt(fontSizeInput), color: "#fff" })}
              style={styles.textInput}
              placeholderTextColor="#aaa"
            />
            <TextInput
              placeholder="Font size"
              keyboardType="number-pad"
              value={fontSizeInput}
              onChangeText={handleFontSizeChange}
              style={styles.textInput}
              placeholderTextColor="#aaa"
            />

            <TouchableOpacity onPress={() => setColorPickerVisible(true)} style={[styles.button, { marginTop: 10 }]}>
              <Text style={styles.buttonText}>Pick Text Color</Text>
            </TouchableOpacity>

            <Modal visible={colorPickerVisible} animationType="slide" transparent={true}>
              <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                  <ColorPicker
                    style={{ width: 300, height: 300 }}
                    value={overlay?.color || "#ffffff"}
                    onComplete={({ hex }) => {
                      setOverlay(prev => prev ? { ...prev, color: hex } : prev);
                      setColorPickerVisible(false);
                    }}
                    onChangeJS={({ hex }) => {
                      setOverlay(prev => prev ? { ...prev, color: hex } : prev);
                    }}
                  >
                    <Preview style={{ height: 50, marginBottom: 20 }} />
                    <Text style={{ color: "#fff", marginBottom: 10 }}>Hue</Text>
                    <HueSlider style={{ marginBottom: 20, height: 30 }} />
                    <Text style={{ color: "#fff", marginBottom: 10 }}>Opacity</Text>
                    <OpacitySlider style={{ marginBottom: 20, height: 30 }} />
                    <Swatches style={{ marginBottom: 20 }} />
                  </ColorPicker>

                  <TouchableOpacity onPress={() => setColorPickerVisible(false)} style={[styles.button, { marginTop: 10 }]}>
                    <Text style={styles.buttonText}>Done</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>

            <TouchableOpacity onPress={addOverlayText} style={[styles.button, { backgroundColor: "#FF9500", marginTop: 10 }]}>
              <Text style={styles.buttonText}>Add Text Overlay</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={addOverlayText} style={[styles.button, { backgroundColor: "#FF9500", marginTop: 10 }]}>
              <Text style={styles.buttonText}>URL-{genVideoUri}</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#1c1c1c", alignItems: "center", padding: 10 },
  button: {
    backgroundColor: "#007AFF",
    padding: 12,
    borderRadius: 10,
    marginBottom: 10,
    marginTop: 10,
    width: 200,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  video: { width: "100%", height: 250, backgroundColor: "#000", borderRadius: 10 },
  controls: { marginVertical: 10, width: "100%", alignItems: "center" },
  playButton: { marginBottom: 10 },
  playButtonText: { color: "#007AFF", fontSize: 18 },
  sliderTrack: { width: SLIDER_WIDTH, height: 12, backgroundColor: "#333", borderRadius: 6, marginTop: 10 },
  textInput: { width: 200, height: 40, backgroundColor: "#333", color: "#fff", borderRadius: 8, paddingHorizontal: 10, marginTop: 5 },
  resizeButton: { width: 30, height: 30, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 15, justifyContent: "center", alignItems: "center" },
  trimButton: { backgroundColor: "green", padding: 12, borderRadius: 10, marginTop: 10 },
  trimButtonText: { color: "#fff", fontSize: 18 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "center", alignItems: "center" },
  modalContent: { backgroundColor: "#2a2a2a", padding: 20, borderRadius: 10 },
});
