// Only read the small, upright square PNG supplied on stdin. Never persist faces.
import Foundation
import Vision
import ImageIO

struct Area: Encodable {
    let x: Double
    let y: Double
    let rx: Double
    let ry: Double
}

func detect() throws -> [Area] {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard data.count <= 1350000, let input = CGImageSourceCreateWithData(data as CFData, nil),
          CGImageSourceGetCount(input) == 1, let image = CGImageSourceCreateImageAtIndex(input, 0, nil),
          image.width == 512, image.height == 512 else { return [] }
    let request = VNDetectFaceLandmarksRequest()
    try VNImageRequestHandler(cgImage: image, orientation: .up).perform([request])
    guard let largest = request.results?.max(by: { $0.boundingBox.width < $1.boundingBox.width }),
          let face = largest.landmarks, let left = face.leftEye, let right = face.rightEye else { return [] }
    func area(_ region: VNFaceLandmarkRegion2D) -> Area? {
        let points = region.pointsInImage(imageSize: CGSize(width: 512, height: 512))
        let xs = points.map { Double($0.x) / 512 }
        let ys = points.map { 1 - Double($0.y) / 512 }
        guard let xa = xs.min(), let xb = xs.max(), let ya = ys.min(), let yb = ys.max(), xb > xa else { return nil }
        return Area(x: (xa + xb) / 2, y: (ya + yb) / 2, rx: (xb - xa) * 0.78, ry: max((yb - ya) * 0.9, (xb - xa) * 0.42))
    }
    return [left, right, face.outerLips].compactMap { $0 }.compactMap(area)
}
let result = (try? detect()) ?? []
FileHandle.standardOutput.write(try JSONEncoder().encode(result))
