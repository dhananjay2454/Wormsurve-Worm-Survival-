/**
 * Node representing a single element in the FIFO Queue.
 */
class QueueNode {
  constructor(value) {
    this.value = value;
    this.next = null;
  }
}

/**
 * Queue Data Structure (FIFO - First In, First Out)
 *
 * Used in WormSurve to represent the worm's body segments:
 * - FRONT = Oldest worm segment (tail) -> removed via dequeue()
 * - REAR  = Newest worm segment (head) -> inserted via enqueue()
 *
 * Implemented with a singly-linked list so enqueue and dequeue run in O(1) time.
 */
class Queue {
  constructor() {
    this.front = null;
    this.rear = null;
    this.length = 0;
  }

  /**
   * ENQUEUE: Inserts a new element at the REAR of the queue.
   * Time Complexity: O(1)
   * @param {*} item - The segment { x, y } to insert.
   */
  enqueue(item) {
    const newNode = new QueueNode(item);
    if (this.isEmpty()) {
      this.front = newNode;
      this.rear = newNode;
    } else {
      this.rear.next = newNode;
      this.rear = newNode;
    }
    this.length += 1;
    return item;
  }

  /**
   * DEQUEUE: Removes and returns the oldest element from the FRONT of the queue.
   * Time Complexity: O(1)
   * @returns {*|null} The removed segment { x, y }, or null if the queue is empty.
   */
  dequeue() {
    if (this.isEmpty()) {
      return null;
    }
    const removedNode = this.front;
    this.front = this.front.next;
    if (!this.front) {
      this.rear = null;
    }
    this.length -= 1;
    return removedNode.value;
  }

  /**
   * PEEK: Returns the element at the FRONT of the queue without removing it.
   * Time Complexity: O(1)
   * @returns {*|null}
   */
  peek() {
    return this.front ? this.front.value : null;
  }

  /**
   * PEEK REAR: Returns the element at the REAR of the queue (the worm's head) without removing it.
   * Time Complexity: O(1)
   * @returns {*|null}
   */
  peekRear() {
    return this.rear ? this.rear.value : null;
  }

  /**
   * IS EMPTY: Checks whether the queue contains zero elements.
   * Time Complexity: O(1)
   * @returns {boolean}
   */
  isEmpty() {
    return this.length === 0;
  }

  /**
   * SIZE: Returns the total number of elements currently in the queue.
   * Time Complexity: O(1)
   * @returns {number}
   */
  size() {
    return this.length;
  }

  /**
   * Removes all elements from the queue.
   */
  clear() {
    this.front = null;
    this.rear = null;
    this.length = 0;
  }

  /**
   * Returns a snapshot array from FRONT (index 0) to REAR (last index)
   * for rendering and collision checks without mutating the queue.
   * @returns {Array<*>}
   */
  toArray() {
    const result = [];
    let current = this.front;
    while (current) {
      result.push(current.value);
      current = current.next;
    }
    return result;
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { Queue, QueueNode };
}
