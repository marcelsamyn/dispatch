import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {VectorTile} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'
Object.assign(window, {THREE, GLTFLoader, cloneRig: clone, VectorTile, PbfReader})
