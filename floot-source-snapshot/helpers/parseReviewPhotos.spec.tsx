import { parseReviewPhotos } from "./parseReviewPhotos";

describe("parseReviewPhotos", () => {
  it("keeps valid pairs", () => {
    expect(parseReviewPhotos([{ filename: "reviews/1/a.jpg", url: "/_cdn/a.jpg" }])).toEqual([{ filename: "reviews/1/a.jpg", url: "/_cdn/a.jpg" }]);
  });
  it("drops malformed entries and non-arrays", () => {
    expect(parseReviewPhotos([null, "x", { filename: 1, url: "u" }, { filename: "f" }])).toEqual([]);
    expect(parseReviewPhotos({})).toEqual([]);
    expect(parseReviewPhotos(null)).toEqual([]);
  });
});
