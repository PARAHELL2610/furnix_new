import {blum110, detailedFreeSpace, detailedHinge, isFreeSpaceD} from './facade-hardware-profiles.mjs';

function configured(choice) {
  return Boolean(choice?.article || choice?.configurationId || choice?.model)
    && Number.isInteger(choice.quantity) && choice.quantity > 0 && choice.quantity <= 100;
}

// Display geometry only, in the cabinet's local frame. Never used as machining data.
export function facadeHardwarePreview(doors, {hinges, lifts} = {}, cabinet) {
  if (!doors.length) return [];
  const previews = [];
  const offsets = {overlay: 0.1, 'half-overlay': 0.18, inset: 0.26};
  for (const [kind, choice] of [['hinges', hinges], ['lifts', lifts]]) {
    if (!configured(choice) || (kind === 'hinges' && !Object.hasOwn(offsets, choice.mounting))) continue;
    if (kind === 'lifts' && cabinet && isFreeSpaceD(choice)) {
      if (choice.quantity === 1 && doors.length === 1) {
        for (const [index, boxes] of detailedFreeSpace(cabinet).entries()) {
          previews.push({key: `lifts:${index}`, kind, partId: doors[0].id, boxes, detailed: true});
        }
      }
      continue;
    }
    for (let index = 0; index < choice.quantity; index++) {
      const doorIndex = index % doors.length;
      const position = Math.floor(index / doors.length);
      const count = Math.floor((choice.quantity - 1 - doorIndex) / doors.length) + 1;
      const {id, center: [x, y, z], size: [width, height, thickness], hingeSide} = doors[doorIndex];
      const gap = Math.min(7, thickness * 0.4);
      const face = z - thickness / 2;
      const markerSize = Math.min(22, (kind === 'hinges' ? height : width) / (count + 1) * 0.6, width * 0.3);
      const at = count === 1 ? 0 : (position + 1) / (count + 1) - 0.5;
      let boxes;
      if (kind === 'hinges') {
        const side = hingeSide === 'right' ? 1 : -1;
        const hingeX = x + side * width * (0.5 - offsets[choice.mounting]);
        const hingeY = y + at * height;
        boxes = [
          {center: [hingeX, hingeY, face - gap / 2], size: [markerSize, markerSize, gap]},
          {center: [hingeX - side * markerSize * 0.65, hingeY, face - gap], size: [markerSize, markerSize * 0.4, gap]},
        ];
      } else {
        const liftX = x + at * width;
        const liftY = y + height * 0.39;
        const body = Math.min(90, height * 0.24);
        boxes = [
          {center: [liftX, liftY - body / 4, face - gap], size: [markerSize, body / 2, gap * 2]},
          {center: [liftX, liftY - body * 0.62, face - gap / 2], size: [markerSize * 0.45, body * 0.45, gap]},
        ];
      }
      const detailed = cabinet && kind === 'hinges' && choice.article === blum110.article && choice.mounting === 'overlay'
        ? detailedHinge(doors[doorIndex], cabinet, y + at * height) : null;
      previews.push({key: `${kind}:${index}`, kind, partId: id, boxes: detailed || boxes, detailed: Boolean(detailed)});
    }
  }
  return previews;
}
