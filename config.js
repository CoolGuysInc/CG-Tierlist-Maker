// Starting setup for the tier list. Everyone can still change tiers on the page itself.
window.TIERLIST_CONFIG = {
  title: "CG Tier List",

  // The characters. To change a picture, replace the file in /images
  // (or point "image" at a different file). "color" shows if there is no picture.
  people: [
    { id: "cobo",   name: "Cobo",   image: "images/cobo.jpg",   color: "#3f8fd2" },
    { id: "taylor", name: "Taylor", image: "images/taylor.jpg", color: "#c95f9b" },
    { id: "zilla",  name: "Zilla",  image: "images/zilla.jpg",  color: "#3f9b62" },
    { id: "zyme",   name: "Zyme",   image: "images/zyme.png",   color: "#8467cf" },
    { id: "hammy",  name: "Hammy",  image: "images/hammy.jpg",  color: "#cf7a35" },
    { id: "lega",   name: "Lega",   image: "images/lega.jpg",   color: "#c94f4f" }
  ],

  // The tiers a new list starts with, top to bottom.
  tiers: [
    { name: "S", color: "#ff7b7b" },
    { name: "A", color: "#ffb46b" },
    { name: "B", color: "#ffe07a" },
    { name: "C", color: "#a5df83" },
    { name: "D", color: "#7cc7f2" }
  ]
};
