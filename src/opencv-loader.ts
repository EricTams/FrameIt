declare global {
  interface Window {
    cv: typeof cv;
  }
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace cv {
    class Mat {
      rows: number;
      cols: number;
      data: Uint8Array;
      data32S: Int32Array;
      constructor();
      constructor(rows: number, cols: number, type: number);
      delete(): void;
      roi(rect: Rect): Mat;
      static zeros(rows: number, cols: number, type: number): Mat;
    }
    class MatVector {
      size(): number;
      get(i: number): Mat;
      delete(): void;
    }
    class Rect {
      x: number;
      y: number;
      width: number;
      height: number;
      constructor(x: number, y: number, w: number, h: number);
    }
    class Point {
      x: number;
      y: number;
      constructor(x: number, y: number);
    }
    class Size {
      constructor(w: number, h: number);
    }
    class Scalar {
      constructor(v0: number, v1?: number, v2?: number, v3?: number);
    }
    function matFromImageData(imageData: ImageData): Mat;
    function cvtColor(src: Mat, dst: Mat, code: number): void;
    function GaussianBlur(src: Mat, dst: Mat, ksize: Size, sigmaX: number): void;
    function Canny(src: Mat, dst: Mat, threshold1: number, threshold2: number): void;
    function findContours(image: Mat, contours: MatVector, hierarchy: Mat, mode: number, method: number): void;
    function contourArea(contour: Mat): number;
    function boundingRect(contour: Mat): Rect;
    function drawContours(image: Mat, contours: MatVector, contourIdx: number, color: Scalar, thickness: number): void;
    function fillPoly(image: Mat, contours: MatVector, color: Scalar): void;
    function bitwise_and(src1: Mat, src2: Mat, dst: Mat, mask?: Mat): void;
    const CV_8UC1: number;
    const CV_8UC4: number;
    const COLOR_RGBA2GRAY: number;
    const RETR_EXTERNAL: number;
    const RETR_LIST: number;
    const RETR_CCOMP: number;
    const CHAIN_APPROX_SIMPLE: number;
  }
}

const OPENCV_CDN_URL = "https://docs.opencv.org/4.10.0/opencv.js";

export async function loadOpenCv(): Promise<void> {
  if (window.cv?.Mat) return;

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = OPENCV_CDN_URL;
    script.async = true;

    script.onerror = () => reject(new Error("Failed to load OpenCV.js from CDN"));

    script.onload = () => {
      const poll = () => {
        if (window.cv?.Mat) {
          resolve();
        } else {
          setTimeout(poll, 50);
        }
      };
      poll();
    };

    document.head.appendChild(script);
  });
}
