-- Run against the existing schema after HousingType and Amenity are populated.
-- Non-destructive: adds two tables; does not update or delete listing records.
USE apartment_finder;

CREATE TABLE IF NOT EXISTS AmenityHierarchy (
    NodeID INT AUTO_INCREMENT PRIMARY KEY,
    NodeName VARCHAR(100) NOT NULL UNIQUE,
    ParentID INT NULL,
    AmenityID INT NULL UNIQUE,
    FOREIGN KEY (ParentID) REFERENCES AmenityHierarchy(NodeID),
    FOREIGN KEY (AmenityID) REFERENCES Amenity(AmenityID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS HousingTypeHierarchy (
    NodeID INT AUTO_INCREMENT PRIMARY KEY,
    NodeName VARCHAR(100) NOT NULL UNIQUE,
    ParentID INT NULL,
    TypeID INT NULL UNIQUE,
    FOREIGN KEY (ParentID) REFERENCES HousingTypeHierarchy(NodeID),
    FOREIGN KEY (TypeID) REFERENCES HousingType(TypeID)
) ENGINE=InnoDB;

-- Resolve existing values by name rather than assuming their IDs.
-- No-op on duplicate keys; review the verification queries below after reruns.
START TRANSACTION;
INSERT INTO AmenityHierarchy (NodeName) VALUES ('Amenities')
    ON DUPLICATE KEY UPDATE NodeName = AmenityHierarchy.NodeName;
SET @amenity_root = (SELECT NodeID FROM AmenityHierarchy WHERE NodeName='Amenities');
INSERT INTO AmenityHierarchy (NodeName, ParentID) VALUES
    ('Laundry', @amenity_root), ('Dishwashing', @amenity_root)
    ON DUPLICATE KEY UPDATE NodeName = AmenityHierarchy.NodeName;
SET @laundry = (SELECT NodeID FROM AmenityHierarchy WHERE NodeName='Laundry');
SET @dishwashing = (SELECT NodeID FROM AmenityHierarchy WHERE NodeName='Dishwashing');
INSERT INTO AmenityHierarchy (NodeName, ParentID, AmenityID)
    SELECT AmenityName, @laundry, AmenityID FROM Amenity
    WHERE AmenityName IN ('In-unit laundry','Shared on-site laundry')
    ON DUPLICATE KEY UPDATE NodeName = AmenityHierarchy.NodeName;
INSERT INTO AmenityHierarchy (NodeName, ParentID, AmenityID)
    SELECT AmenityName, @dishwashing, AmenityID FROM Amenity
    WHERE AmenityName='Dishwasher'
    ON DUPLICATE KEY UPDATE NodeName = AmenityHierarchy.NodeName;

INSERT INTO HousingTypeHierarchy (NodeName) VALUES ('Residential housing')
    ON DUPLICATE KEY UPDATE NodeName = HousingTypeHierarchy.NodeName;
SET @housing_root = (SELECT NodeID FROM HousingTypeHierarchy WHERE NodeName='Residential housing');
INSERT INTO HousingTypeHierarchy (NodeName, ParentID) VALUES ('Multi-unit housing', @housing_root)
    ON DUPLICATE KEY UPDATE NodeName = HousingTypeHierarchy.NodeName;
SET @multi = (SELECT NodeID FROM HousingTypeHierarchy WHERE NodeName='Multi-unit housing');
INSERT INTO HousingTypeHierarchy (NodeName, ParentID, TypeID)
    SELECT TypeName, @multi, TypeID FROM HousingType
    WHERE TypeName IN ('Apartment','Duplex')
    ON DUPLICATE KEY UPDATE NodeName = HousingTypeHierarchy.NodeName;
COMMIT;

SELECT * FROM AmenityHierarchy ORDER BY NodeID;
SELECT * FROM HousingTypeHierarchy ORDER BY NodeID;
-- Both queries below should return zero rows for the current repository seed.
SELECT a.AmenityID, a.AmenityName FROM Amenity a
LEFT JOIN AmenityHierarchy h ON h.AmenityID=a.AmenityID WHERE h.NodeID IS NULL;
SELECT t.TypeID, t.TypeName FROM HousingType t
LEFT JOIN HousingTypeHierarchy h ON h.TypeID=t.TypeID WHERE h.NodeID IS NULL;
