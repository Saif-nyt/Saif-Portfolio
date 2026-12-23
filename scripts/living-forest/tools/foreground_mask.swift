import Foundation
import Vision
import CoreImage
import CoreVideo

// macOS Vision foreground-instance mask: writes an 8-bit grayscale matte PNG
// for the dominant foreground subject of the input image.
// Usage: swift foreground_mask.swift <input image> <output mask png> [scale]

let args = CommandLine.arguments
guard args.count >= 3 else {
    FileHandle.standardError.write("usage: foreground_mask.swift <in> <out> [maxDim]\n".data(using: .utf8)!)
    exit(64)
}
let inURL = URL(fileURLWithPath: args[1])
let outURL = URL(fileURLWithPath: args[2])
let maxDim = args.count > 3 ? (Double(args[3]) ?? 0) : 0

guard let src = CIImage(contentsOf: inURL) else {
    FileHandle.standardError.write("cannot load image\n".data(using: .utf8)!)
    exit(2)
}
var work = src
if maxDim > 0 {
    let extent = src.extent
    let scale = min(1.0, maxDim / max(extent.width, extent.height))
    if scale < 1.0 {
        work = src.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    }
}
let handler = VNImageRequestHandler(ciImage: work, options: [:])
let request = VNGenerateForegroundInstanceMaskRequest()
do {
    try handler.perform([request])
} catch {
    FileHandle.standardError.write("vision error: \(error)\n".data(using: .utf8)!)
    exit(3)
}
guard let result = request.results?.first else {
    FileHandle.standardError.write("no foreground instances\n".data(using: .utf8)!)
    exit(4)
}
do {
    let maskBuffer = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler)
    let maskCI = CIImage(cvPixelBuffer: maskBuffer)
    let ctx = CIContext(options: [.useSoftwareRenderer: false])
    let gray = CGColorSpace(name: CGColorSpace.linearGray) ?? CGColorSpaceCreateDeviceGray()
    try ctx.writePNGRepresentation(of: maskCI, to: outURL, format: .L8, colorSpace: gray)
    print("instances: \(result.allInstances.count), mask: \(Int(maskCI.extent.width))x\(Int(maskCI.extent.height))")
} catch {
    FileHandle.standardError.write("mask error: \(error)\n".data(using: .utf8)!)
    exit(5)
}
