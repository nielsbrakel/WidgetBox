const Homey = require("homey");

class WidgetBoxVideo extends Homey.App {
  async onInit() {
    this.log("Pane Media has been initialized");
  }
}

module.exports = WidgetBoxVideo;
