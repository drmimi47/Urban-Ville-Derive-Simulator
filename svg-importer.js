import SvgParser from "./svg-parser.js";

export default class SvgImporter {
  constructor (onParseCallback) {
    this.importer = document.querySelector('#upload-input');
    this.importer.addEventListener('change', this.importProject.bind(this));

    this.onParseCallback = onParseCallback || _.identity;
  }

  startImport (event) {
    this.importer.click();
  }

  importProject (event) {
    var file = event.target.files[0];

    if (file) {
      var reader = new FileReader();

      reader.onload = (e) => {
        try {
          const content = e.target.result;
          const parser = new SvgParser();
          const results = parser.parseSVG(content);

          console.debug(results);

          this.onParseCallback(results);
        } catch (error) {
          console.debug(error);
        }
      };

      reader.readAsText(file);
    }
  }
}
