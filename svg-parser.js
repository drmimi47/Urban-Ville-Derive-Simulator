// import _ from './lodash.js';

export default class SvgParser {
  constructor () {
  }

  /* parseSVGPathsToPoints
  Given the contents of an svg file as a string, return an array of path objects.
  */
  parseSVG (svgText) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');

    // Get all <path> elements within the SVG
    const pathElements = doc.querySelectorAll('path');

    // Iterate over each <path> element and extract points from the 'd' attribute.
    const pathsData = _.map(pathElements, this.getPathFromPathElement.bind(this));

    // Filter out bad paths.
    const paths = _.filter(pathsData, _.isArray);

    // For now, circles are used exclusively as registration markers.
    const circleElements = doc.querySelectorAll('circle');

    // Extract cx and cy coordinates/attributes from all circles.
    // const circlesData = _.map(circleElements, this.getCenterOfCircle.bind(this));

    return {
      paths,
      // registrations: circlesData
    }
  }

  parseCirlceToPath (circleElement) {

  }

  getPathFromPathElement (pathElement) {
    const dAttribute = pathElement.getAttribute('d');
    if (dAttribute) {
      return this.parsePath(dAttribute);
    } else {
      return null;
    }
  }

  /* parsePath
  Given the content of the 'd' attribute of an SVG path element, return an array of points
  in the format {x:, y:}.
  */
  parsePath (pathData) {
    // Regular expression to match path data components
    const regex = /([MLCZz])([\d,-\.]+)?/g;
    let commands = [...pathData.matchAll(regex)];

    if (_.isEmpty(commands)) {
      return [];
    }

    // Initialize an array to hold the points and a position tracker
    let points = [];
    let startPosition = { x: 0, y: 0 };
    let currentPosition = { x: 0, y: 0 };

    // Helper function to add a point to the list
    const addPoint = (x, y) => {
      points.push({ x: parseFloat(x), y: parseFloat(y) });
    };

    commands.forEach(match => {
      let command = match[1].toUpperCase();
      let args = match[2]?.split(/[\s,]+/);

      switch (command) {
        case 'M': // Move to
          currentPosition.x = args[0];
          currentPosition.y = args[1];
          startPosition.x = currentPosition.x;
          startPosition.y = currentPosition.y;
          addPoint(args[0], args[1]);
          break;

        case 'L': // Line to
          for (let i = 0; i < args.length; i += 2) {
            currentPosition.x = args[i];
            currentPosition.y = args[i + 1];
            addPoint(args[i], args[i + 1]);
          }
          break;

        case 'C': // Cubic Bezier curve
          for (let i = 0; i < args.length; i += 6) {
            let x2 = args[i + 4], y2 = args[i + 5];
            currentPosition.x = x2;
            currentPosition.y = y2;
            addPoint(x2, y2);
          }
          break;

        case 'Z': // Close path
          if (startPosition.x !== currentPosition.x || startPosition.y !== currentPosition.y) {
            addPoint(startPosition.x, startPosition.y);
          }
          break;

        // Add more cases for other path commands (e.g., Q for Quadratic Bezier)
      }
    });

    return points;
  }

  getCenterOfCircle (circleElt) {
    const cx = _.toNumber(circleElt.getAttribute('cx'));
    const cy = _.toNumber(circleElt.getAttribute('cy'));
    return { x: cx, y: cy };
  }
}
