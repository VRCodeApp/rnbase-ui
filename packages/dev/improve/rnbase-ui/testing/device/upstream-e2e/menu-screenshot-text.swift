import Foundation
import Vision

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
let image = URL(fileURLWithPath: CommandLine.arguments[1])
try VNImageRequestHandler(url: image).perform([request])
let lines = (request.results ?? []).compactMap { observation -> [String: Any]? in
  guard let text = observation.topCandidates(1).first?.string else { return nil }
  let box = observation.boundingBox
  return ["text": text, "x": box.midX, "y": 1 - box.midY]
}
let data = try JSONSerialization.data(withJSONObject: lines)
FileHandle.standardOutput.write(data)
