const Homey = require("homey");

class WidgetBoxLayout extends Homey.App {
  async onInit() {
    this.log("Pane Frame has been initialized");
  }
}

module.exports = WidgetBoxLayout;
