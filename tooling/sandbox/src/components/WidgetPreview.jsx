import { forwardRef, useEffect, useRef, useState } from "react";
import { previewScale } from "../lib/layout";

const WidgetPreview = forwardRef(function WidgetPreview({ selectedWidget, ...props }, ref) {
  if (!selectedWidget) {
    return (
      <div className="preview-content">
        <div className="empty-state">Select a widget to preview</div>
      </div>
    );
  }
  return <PreviewStage ref={ref} selectedWidget={selectedWidget} {...props} />;
});

/**
 * Shows the widget at its real Homey width. When the room is narrower, the frame is scaled down
 * with a transform and the box around it takes the scaled size, so nothing overflows or clips.
 */
const PreviewStage = forwardRef(function PreviewStage(
  { selectedWidget, widgetHeight, previewWidth, iframeKey, onIframeLoad },
  ref,
) {
  const contentRef = useRef(null);
  const frameRef = useRef(null);
  const [room, setRoom] = useState(0);
  const [frameHeight, setFrameHeight] = useState(0);

  // A transform changes neither measurement, so scaling does not feed back into itself. The
  // room is the content box (inside the padding); the frame's height includes its border.
  useEffect(() => {
    const content = contentRef.current;
    const frame = frameRef.current;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === content) setRoom(entry.contentBoxSize[0].inlineSize);
        else setFrameHeight(entry.borderBoxSize[0].blockSize);
      }
    });
    observer.observe(content);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const isPercentageHeight = typeof widgetHeight === "string" && widgetHeight.endsWith("%");
  const scale = previewScale(previewWidth, room);
  const scaled = scale < 1;

  return (
    <div className="preview-content" ref={contentRef}>
      <div className="preview-stage">
        <div
          className="preview-scaler"
          style={scaled ? { width: previewWidth * scale, height: frameHeight * scale } : undefined}
        >
          <div
            ref={frameRef}
            className="device-frame"
            style={{
              width: `${previewWidth}px`,
              // The scale changes at once, so the width must too, or the two run out of step.
              ...(scaled
                ? { transform: `scale(${scale})`, transformOrigin: "0 0", transition: "none" }
                : {}),
            }}
          >
            <div
              className={selectedWidget.isTransparent ? "" : "homey-card"}
              style={{
                width: "100%",
                ...(isPercentageHeight
                  ? {
                      aspectRatio: `${100 / parseFloat(widgetHeight)}`,
                      height: "auto",
                    }
                  : {
                      height: `${widgetHeight}px`,
                    }),
                position: "relative",
              }}
            >
              <iframe
                key={iframeKey}
                ref={ref}
                src={selectedWidget.path}
                onLoad={onIframeLoad}
                title="Widget Sandbox"
                className="widget-iframe"
              />
            </div>
          </div>
        </div>
        {scaled && (
          <p className="preview-scale">
            {previewWidth} px wide, shown at {Math.round(scale * 100)}%
          </p>
        )}
      </div>
    </div>
  );
});

export default WidgetPreview;
