// Regenerates the app icons and splash image: swift scripts/make-icons.swift

import AppKit
let out = "assets/images/"
func rgb(_ hex: Int) -> NSColor { NSColor(srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1) }
let accent = rgb(0xb23a14), paper = rgb(0xfaf8f4), ink = rgb(0x1c1a17)

// A speech bubble: round on three corners, square on the one where its tail is (the app's motif).
func bubble(_ r: NSRect, _ radius: CGFloat, squareLeft: Bool) -> NSBezierPath {
  let p = NSBezierPath(roundedRect: r, xRadius: radius, yRadius: radius)
  p.append(NSBezierPath(rect: NSRect(x: squareLeft ? r.minX : r.maxX - radius, y: r.minY, width: radius, height: radius)))
  p.windingRule = .nonZero
  return p
}
func glyph(_ s: String, _ size: CGFloat, _ color: NSColor, in r: NSRect, cut: Bool) {
  let font = NSFont.systemFont(ofSize: size, weight: .heavy)
  let text = NSAttributedString(string: s, attributes: [.font: font, .foregroundColor: color])
  let box = text.size()
  NSGraphicsContext.current!.compositingOperation = cut ? .destinationOut : .sourceOver
  text.draw(at: NSPoint(x: r.midX - box.width / 2, y: r.midY - box.height / 2))
  NSGraphicsContext.current!.compositingOperation = .sourceOver
}
// Drawn on a 1024 grid; `scale` shrinks it around the center.
func mark(scale: CGFloat, mono: Bool) {
  let t = NSAffineTransform(); t.translateX(by: 512, yBy: 512); t.scale(by: scale); t.translateX(by: -512, yBy: -512); t.concat()
  let back = NSRect(x: 132, y: 372, width: 500, height: 480), front = NSRect(x: 392, y: 172, width: 500, height: 480)
  (mono ? NSColor.white : ink).setFill(); bubble(back, 150, squareLeft: true).fill()
  glyph("文", 270, paper, in: NSRect(x: 132, y: 440, width: 440, height: 400), cut: mono)
  // A gap around the front bubble keeps the two apart at small sizes.
  if mono { NSGraphicsContext.current!.compositingOperation = .destinationOut; NSColor.black.setFill() } else { accent.setFill() }
  bubble(front.insetBy(dx: -28, dy: -28), 178, squareLeft: false).fill()
  NSGraphicsContext.current!.compositingOperation = .sourceOver
  (mono ? NSColor.white : paper).setFill(); bubble(front, 150, squareLeft: false).fill()
  glyph("A", 320, accent, in: front, cut: mono)
}
func png(_ name: String, _ size: Int, alpha: Bool, _ draw: () -> Void) {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!.retagging(with: .sRGB)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let t = NSAffineTransform(); t.scale(by: CGFloat(size) / 1024); t.concat()
  draw()
  NSGraphicsContext.restoreGraphicsState()
  var data = rep.representation(using: .png, properties: [:])!
  if !alpha { // the store rejects an icon with transparency
    let cg = rep.cgImage!
    let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    ctx.draw(cg, in: CGRect(x: 0, y: 0, width: size, height: size))
    data = NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!
  }
  try! data.write(to: URL(fileURLWithPath: out + name))
}
png("icon.png", 1024, alpha: false) { accent.setFill(); NSRect(x: 0, y: 0, width: 1024, height: 1024).fill(); mark(scale: 0.92, mono: false) }
// Adaptive icons are masked to the middle two thirds.
png("android-icon-foreground.png", 1024, alpha: true) { mark(scale: 0.68, mono: false) }
png("android-icon-monochrome.png", 1024, alpha: true) { mark(scale: 0.68, mono: true) }
png("splash-icon.png", 512, alpha: true) { accent.setFill(); NSBezierPath(roundedRect: NSRect(x: 0, y: 0, width: 1024, height: 1024), xRadius: 230, yRadius: 230).fill(); mark(scale: 0.92, mono: false) }
png("favicon.png", 48, alpha: true) { accent.setFill(); NSBezierPath(roundedRect: NSRect(x: 0, y: 0, width: 1024, height: 1024), xRadius: 230, yRadius: 230).fill(); mark(scale: 0.95, mono: false) }
