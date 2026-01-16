const fs = require('fs');
const path = '/Users/efficacy/Downloads/htmldesignedit/src/components/CanvasStage.jsx';
const replacementPath = '/Users/efficacy/Downloads/htmldesignedit/replacement_code.txt';

const fileContent = fs.readFileSync(path, 'utf8').split('\n');
const replacementCode = fs.readFileSync(replacementPath, 'utf8').split('\n');

// Find start and end indices
// Start: Line 603 (index 602)
// End: Line 888 (index 887)

// Let's verify start and end content matches roughly what we expect to avoid catastrophe
const startLineContent = fileContent[602]; // "   const handleMouseDown = (e) => {"
if (!startLineContent.includes('const handleMouseDown')) {
    console.error('Start line mismatch:', startLineContent);
    process.exit(1);
}

const endLineContent = fileContent[888]; // "   const handleMouseMove = (e) => {"
if (!endLineContent.includes('const handleMouseMove')) {
    console.error('End line mismatch:', endLineContent);
    process.exit(1);
}

// Lines to remove: 602 to 887 (inclusive)
// Length to remove: 888 - 602 = 286 lines.
// Splice usage: array.splice(start, deleteCount, ...items)

// We want to replace everything BETWEEN 602 (handleMouseDown) and 888 (handleMouseMove).
// Wait, new code includes "const handleMouseDown".
// So we want to replace starting FROM 602.
// And ending BEFORE 888.
// Index 888 is handleMouseMove.
// Index 887 is "  };" or "}" or blank.

// So we start at 602.
// Delete count = 888 - 602 = 286 lines.
// This removes indices 602 up to 887.
// Index 888 becomes index 602 + length_of_new_code.

fileContent.splice(602, 286, ...replacementCode);

fs.writeFileSync(path, fileContent.join('\n'));
console.log('Successfully applied fix to CanvasStage.jsx');
