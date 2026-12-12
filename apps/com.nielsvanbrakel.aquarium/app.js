const Homey = require("homey");

class PocketAquarium extends Homey.App {
  async onInit() {
    this.log("Pane Play has been initialized");
  }
}

module.exports = PocketAquarium;
