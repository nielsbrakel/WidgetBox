/**
 * An app's icon as Homey shows it: the manifest's monochrome icon.svg in white on its brand
 * colour, or the name's first letter when the app has no icon.
 */
export default function AppIcon({ app, name, size = "md" }) {
  const style = app.brandColor ? { backgroundColor: app.brandColor } : undefined;
  return (
    <span className={`app-icon app-icon-${size}`} style={style} aria-hidden="true">
      {app.icon ? (
        <span
          className="app-icon-glyph"
          style={{ maskImage: `url("${app.icon}")`, WebkitMaskImage: `url("${app.icon}")` }}
        />
      ) : (
        <span className="app-icon-letter">{name.slice(0, 1)}</span>
      )}
    </span>
  );
}
